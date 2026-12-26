import { DocumentVariables, DTPElement, Page, PRESETS, TextStyle } from '../types';
import { repairThreads } from './threads';
import type { PersistedProjectData } from '../store/useDocumentStore';

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Give repeated element ids fresh ones (`id-2`, `id-3`, ...). AI-written files
 * often reuse an id; left as is, selecting, moving or deleting one element
 * would hit every element sharing it. Links (`nextFrameId`) keep pointing at
 * the first element with that id.
 */
export const dedupeElementIds = <T extends { id: string }>(elements: T[]): T[] => {
  const used = new Set(elements.map((el) => el.id));
  const seen = new Set<string>();
  return elements.map((el) => {
    if (!seen.has(el.id)) {
      seen.add(el.id);
      return el;
    }
    let n = 2;
    while (used.has(`${el.id}-${n}`)) n++;
    const id = `${el.id}-${n}`;
    used.add(id);
    seen.add(id);
    return { ...el, id };
  });
};

/**
 * Validate the parsed contents of a .dtp / .json project file. Returns null when
 * it isn't a usable project. Anything that got past this unchecked (an unknown
 * preset, an empty page list) would crash the editor — and, via autosave, keep
 * crashing it on every later start.
 */
export const parseProjectFile = (data: unknown): PersistedProjectData | null => {
  if (!isRecord(data) || !Array.isArray(data.pages) || !Array.isArray(data.elements)) return null;

  const pages = data.pages.filter((p) => isRecord(p) && typeof p.id === 'string') as unknown as Page[];
  if (!pages.some((p) => !p.isMaster)) return null;

  const isValidElement = (el: unknown) =>
    isRecord(el) &&
    typeof el.id === 'string' &&
    typeof el.type === 'string' &&
    typeof el.pageId === 'string' &&
    [el.x, el.y, el.width, el.height].every((n) => typeof n === 'number' && Number.isFinite(n));

  const variables: DocumentVariables = {};
  if (isRecord(data.variables)) {
    for (const [key, value] of Object.entries(data.variables)) variables[key] = String(value ?? '');
  }

  const textStyles = Array.isArray(data.textStyles)
    ? (data.textStyles.filter(
        (s) =>
          isRecord(s) && typeof s.id === 'string' && typeof s.name === 'string' && isRecord(s.props),
      ) as unknown as TextStyle[])
    : undefined;
  const print = isRecord(data.printSettings) ? data.printSettings : {};
  const bleedMm = Number(print.bleedMm);

  const preset = data.preset as keyof typeof PRESETS;
  return {
    projectName:
      typeof data.projectName === 'string' && data.projectName
        ? data.projectName
        : 'インポートしたドキュメント',
    preset: Object.hasOwn(PRESETS, preset) ? preset : 'A4',
    isLandscape: data.isLandscape === true,
    pages: pages.map((p) => ({
      ...p,
      name: String(p.name ?? 'ページ'),
      backgroundColor: typeof p.backgroundColor === 'string' ? p.backgroundColor : '#ffffff',
    })),
    elements: repairThreads(dedupeElementIds(data.elements.filter(isValidElement).map((el) => ({
      ...(el as DTPElement),
      rotation: Number((el as DTPElement).rotation) || 0,
      opacity: (el as DTPElement).opacity ?? 1,
      visible: (el as DTPElement).visible !== false,
      locked: (el as DTPElement).locked === true,
    })))),
    variables,
    textStyles,
    printSettings: {
      bleedMm: bleedMm > 0 && bleedMm <= 10 ? bleedMm : 0,
      cropMarks: print.cropMarks === true,
    },
  };
};
