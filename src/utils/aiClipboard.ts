import standaloneGuide from '../../docs/dtp-web-designer-skill-standalone.md?raw';
import { DTPElement, ElementType, PRESETS } from '../types';
import type { PersistedProjectData } from '../store/useDocumentStore';
import { getPageDimensions } from './geometry';
import { dedupeElementIds, parseProjectFile } from './projectFile';
import { repairThreads } from './threads';

export const AI_STANDALONE_GUIDE: string = standaloneGuide;

const VALID_ELEMENT_TYPES = new Set<string>([
  'text',
  'markdown',
  'latex',
  'typst',
  'html',
  'image',
  'shape',
  'mermaid',
]);

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isFiniteNumber = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);

export interface AiProjectParseResult {
  kind: 'project';
  data: PersistedProjectData;
  warnings: string[];
  stats: {
    normalPages: number;
    masterPages: number;
    elementCount: number;
  };
}

export interface AiElementsParseResult {
  kind: 'elements';
  elements: DTPElement[];
  warnings: string[];
}

export interface AiErrorParseResult {
  kind: 'error';
  message: string;
  aiFixPrompt: string;
}

export type AiParseResult =
  | AiProjectParseResult
  | AiElementsParseResult
  | AiErrorParseResult;

/**
 * Extract JSON candidate strings from raw clipboard text (supports full AI
 * responses with surrounding prose and ```json ... ``` fenced blocks).
 */
export const extractJsonCandidates = (raw: string): string[] => {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  const candidates: string[] = [];
  const seen = new Set<string>();
  const push = (s: string) => {
    const t = s.trim();
    if (t && !seen.has(t)) {
      seen.add(t);
      candidates.push(t);
    }
  };

  // 1. Prefer fenced code blocks (last block first, since AI often writes a short
  //    example or plan before the final full JSON).
  const fenced: string[] = [];
  const fenceRe = /```(?:json|dtp)?\s*\r?\n([\s\S]*?)```/gi;
  for (const match of trimmed.matchAll(fenceRe)) {
    const body = match[1]?.trim();
    if (body && (body.startsWith('{') || body.startsWith('['))) {
      fenced.push(body);
    }
  }
  for (let i = fenced.length - 1; i >= 0; i--) {
    push(fenced[i]);
  }

  // 2. Whole text as-is
  push(trimmed);

  // 3. Outer object {...} or array [...] slice when prose surrounds raw JSON
  const firstObj = trimmed.indexOf('{');
  const lastObj = trimmed.lastIndexOf('}');
  if (firstObj !== -1 && lastObj > firstObj) {
    push(trimmed.slice(firstObj, lastObj + 1));
  }
  const firstArr = trimmed.indexOf('[');
  const lastArr = trimmed.lastIndexOf(']');
  if (firstArr !== -1 && lastArr > firstArr) {
    push(trimmed.slice(firstArr, lastArr + 1));
  }

  return candidates;
};

const normalizeElement = (raw: unknown, fallbackPageId = 'p1'): DTPElement | null => {
  if (!isRecord(raw)) return null;
  if (typeof raw.type !== 'string' || !VALID_ELEMENT_TYPES.has(raw.type)) return null;
  if (![raw.x, raw.y, raw.width, raw.height].every(isFiniteNumber)) return null;
  if ((raw.width as number) <= 0 || (raw.height as number) <= 0) return null;

  const id =
    typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim()
      : `ai-el-${Math.random().toString(36).substring(2, 8)}`;
  const pageId =
    typeof raw.pageId === 'string' && raw.pageId.trim() ? raw.pageId.trim() : fallbackPageId;

  return {
    ...(raw as unknown as DTPElement),
    id,
    type: raw.type as ElementType,
    pageId,
    rotation: Number(raw.rotation) || 0,
    opacity: isFiniteNumber(raw.opacity) ? raw.opacity : 1,
    visible: raw.visible !== false,
    locked: raw.locked === true,
  };
};

const rectsOverlap = (a: DTPElement, b: DTPElement): boolean =>
  a.x < b.x + b.width &&
  a.x + a.width > b.x &&
  a.y < b.y + b.height &&
  a.y + a.height > b.y;

/** Lightweight layout warnings shown before applying AI-generated JSON. */
export const diagnoseElements = (
  elements: DTPElement[],
  pageWidth: number,
  pageHeight: number,
  bleedMm = 0,
): string[] => {
  const warnings: string[] = [];
  const tol = Math.max(0, bleedMm) * 3.78 + 2;

  for (const el of elements) {
    if (
      el.x < -tol ||
      el.y < -tol ||
      el.x + el.width > pageWidth + tol ||
      el.y + el.height > pageHeight + tol
    ) {
      warnings.push(
        `要素「${el.id}」が用紙範囲（${pageWidth}×${pageHeight}px）からはみ出しています。`,
      );
    }
    if (el.type === 'shape' && !el.fillColor && !el.borderWidth) {
      warnings.push(
        `図形「${el.id}」に fillColor も borderWidth も未指定です（透明になります）。`,
      );
    }
  }

  // Check overlapping text/markdown boxes per page
  const byPage = new Map<string, DTPElement[]>();
  for (const el of elements) {
    if (el.type === 'text' || el.type === 'markdown') {
      const list = byPage.get(el.pageId) ?? [];
      list.push(el);
      byPage.set(el.pageId, list);
    }
  }
  for (const list of byPage.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        if (rectsOverlap(list[i], list[j])) {
          warnings.push(`テキスト要素「${list[i].id}」と「${list[j].id}」の枠が重なっています。`);
        }
      }
    }
  }

  return warnings.slice(0, 8);
};

export const buildAiFixPrompt = (errorMessage: string): string =>
  [
    '先ほどの .dtp JSON を MarkPress に読み込んだところ、以下のエラーが発生しました。',
    `エラー内容: ${errorMessage}`,
    '',
    'ガイドの仕様に従って修正し、省略（...）やコメントを含まない完全で有効な JSON のみを ```json コードブロックで再出力してください。',
  ].join('\n');

/**
 * Parse clipboard / pasted text from an external AI.
 * Accepts either a full .dtp project, an array of DTPElements, or a single DTPElement.
 */
export const parseAiClipboardText = (raw: string): AiParseResult => {
  const candidates = extractJsonCandidates(raw);
  if (candidates.length === 0) {
    const message = 'テキストが空です。AI が出力した JSON を貼り付けてください。';
    return { kind: 'error', message, aiFixPrompt: buildAiFixPrompt(message) };
  }

  let lastJsonError = '';
  for (const candidate of candidates) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(candidate);
    } catch (err) {
      lastJsonError = err instanceof Error ? err.message : 'JSON の構文エラーです。';
      continue;
    }

    // 1. Full project (.dtp)
    const project = parseProjectFile(parsed);
    if (project) {
      const { width, height } = getPageDimensions(project.preset, project.isLandscape);
      const normalPages = project.pages.filter((p) => !p.isMaster).length;
      const masterPages = project.pages.length - normalPages;
      const warnings = diagnoseElements(
        project.elements,
        width,
        height,
        project.printSettings?.bleedMm ?? 0,
      );
      return {
        kind: 'project',
        data: project,
        warnings,
        stats: {
          normalPages,
          masterPages,
          elementCount: project.elements.length,
        },
      };
    }

    // 2. Partial paste: array of elements
    if (Array.isArray(parsed) && parsed.length > 0) {
      const normalized = parsed
        .map((item) => normalizeElement(item))
        .filter((el): el is DTPElement => el !== null);
      if (normalized.length > 0) {
        const repaired = repairThreads(normalized);
        return {
          kind: 'elements',
          elements: repaired,
          warnings: [],
        };
      }
    }

    // 3. Partial paste: { elements: [...] } without pages, or single element object
    if (isRecord(parsed)) {
      if (Array.isArray(parsed.elements) && parsed.elements.length > 0) {
        const normalized = parsed.elements
          .map((item) => normalizeElement(item))
          .filter((el): el is DTPElement => el !== null);
        if (normalized.length > 0) {
          return {
            kind: 'elements',
            elements: repairThreads(normalized),
            warnings: [],
          };
        }
      }
      const single = normalizeElement(parsed);
      if (single) {
        return {
          kind: 'elements',
          elements: [single],
          warnings: [],
        };
      }
    }
  }

  const message = lastJsonError
    ? `JSON を解析できませんでした（${lastJsonError}）。末尾カンマやクォートのエスケープ漏れを確認してください。`
    : 'MarkPress 形式の JSON（pages と elements、または要素配列）が見つかりませんでした。';
  return {
    kind: 'error',
    message,
    aiFixPrompt: buildAiFixPrompt(message),
  };
};

/**
 * Fast check used by global Ctrl+V handler to decide whether clipboard text is
 * a valid DTP document or element snippet without interfering with normal paste.
 */
export const isDtpClipboardPayload = (raw: string): boolean => {
  const trimmed = raw.trim();
  if (!trimmed || (!trimmed.includes('{') && !trimmed.includes('['))) return false;
  if (
    !trimmed.includes('"elements"') &&
    !trimmed.includes('"pages"') &&
    !trimmed.includes('"type"')
  ) {
    return false;
  }
  const result = parseAiClipboardText(trimmed);
  return result.kind === 'project' || result.kind === 'elements';
};

/**
 * Retarget incoming elements to `targetPageId`, resolving any ID collisions
 * against `existingIds` while preserving `nextFrameId` and `groupId` links.
 */
export const prepareElementsForPage = (
  incoming: DTPElement[],
  targetPageId: string,
  existingIds: Set<string>,
): DTPElement[] => {
  const used = new Set(existingIds);
  const idMap = new Map<string, string>();
  const groupMap = new Map<string, string>();

  const allocateId = (base: string): string => {
    if (!used.has(base)) {
      used.add(base);
      return base;
    }
    let idx = 2;
    while (used.has(`${base}-${idx}`)) idx++;
    const next = `${base}-${idx}`;
    used.add(next);
    return next;
  };

  // Repeated ids inside the paste would map to one new id and collide.
  const unique = dedupeElementIds(incoming);
  for (const el of unique) {
    idMap.set(el.id, allocateId(el.id));
    if (el.groupId && !groupMap.has(el.groupId)) {
      groupMap.set(el.groupId, `grp-ai-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`);
    }
  }

  const remapped = unique.map((el) => ({
    ...el,
    id: idMap.get(el.id) ?? el.id,
    pageId: targetPageId,
    nextFrameId: el.nextFrameId ? idMap.get(el.nextFrameId) : undefined,
    groupId: el.groupId ? groupMap.get(el.groupId) : undefined,
  }));

  return repairThreads(remapped);
};

/** Strip default-valued properties so the JSON copied to an external AI stays compact. */
const stripElementDefaults = (el: DTPElement): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(el)) {
    if (value === undefined) continue;
    if (key === 'rotation' && value === 0) continue;
    if (key === 'opacity' && value === 1) continue;
    if (key === 'locked' && value === false) continue;
    if (key === 'visible' && value === true) continue;
    if (key === 'padding' && value === 0) continue;
    if (key === 'borderRadius' && value === 0) continue;
    if (key === 'borderWidth' && value === 0) continue;
    if (key === 'borderStyle' && value === 'none') continue;
    if (key === 'backgroundColor' && value === 'transparent') continue;
    if (key === 'boxShadow' && value === 'none') continue;
    out[key] = value;
  }
  return out;
};

/**
 * Serialize the current document (or a single page) into a compact .dtp JSON
 * ready to paste into an external chat AI.
 */
export const serializeProjectForAi = (
  data: PersistedProjectData,
  options?: { onlyPageId?: string },
): string => {
  const pages = options?.onlyPageId
    ? data.pages.filter((p) => p.id === options.onlyPageId || p.isMaster)
    : data.pages;
  const pageIdSet = new Set(pages.map((p) => p.id));
  const elements = data.elements
    .filter((el) => pageIdSet.has(el.pageId))
    .map(stripElementDefaults);

  const payload: Record<string, unknown> = {
    projectName: data.projectName,
    preset: Object.hasOwn(PRESETS, data.preset) ? data.preset : 'A4',
  };
  if (data.isLandscape) payload.isLandscape = true;
  payload.pages = pages;
  payload.elements = elements;

  if (data.variables && Object.keys(data.variables).length > 0) {
    payload.variables = data.variables;
  }
  if (data.textStyles && data.textStyles.length > 0) {
    payload.textStyles = data.textStyles;
  }
  if (data.printSettings && (data.printSettings.bleedMm > 0 || data.printSettings.cropMarks)) {
    payload.printSettings = data.printSettings;
  }

  return JSON.stringify(payload, null, 2);
};
