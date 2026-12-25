import { DocumentVariables } from '../types';

export interface SystemVariableDef {
  key: string;
  label: string;
  example: string;
}

export const SYSTEM_VARIABLE_DEFS: SystemVariableDef[] = [
  { key: 'page', label: 'ページ番号', example: '1' },
  { key: 'pages', label: '総ページ数', example: '4' },
  { key: 'totalPages', label: '総ページ数 (別名)', example: '4' },
  { key: 'pageName', label: 'ページ名', example: 'ページ 1' },
  { key: 'projectName', label: 'ドキュメント名', example: '企画提案書' },
  { key: 'date', label: '今日の日付 (ISO)', example: '2026-12-25' },
  { key: 'dateJP', label: '今日の日付 (和式)', example: '2026年12月25日' },
  { key: 'year', label: '年 (4桁)', example: '2026' },
  { key: 'month', label: '月 (2桁)', example: '12' },
  { key: 'day', label: '日 (2桁)', example: '25' },
];

export interface VariableContext {
  pageIndex: number;
  totalPages: number;
  pageName?: string;
  projectName?: string;
  customVariables?: DocumentVariables;
  /** Optional per-record values (used by CSV/JSON data merge). */
  recordVariables?: DocumentVariables;
  /** Optional reference date for deterministic testing. */
  now?: Date;
}

// Matches {{ key }} or {{ key | fallback }} where key contains no braces or pipes.
const VARIABLE_TOKEN_RE = /\{\{\s*([^|{}]+?)(?:\s*\|\s*([^{}]*?))?\s*\}\}/g;

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** Compute the built-in system variable map for a given render context. */
export function buildSystemVariables(ctx: VariableContext): Record<string, string> {
  const d = ctx.now ?? new Date();
  const year = String(d.getFullYear());
  const month = pad2(d.getMonth() + 1);
  const day = pad2(d.getDate());

  return {
    page: String(ctx.pageIndex),
    pages: String(ctx.totalPages),
    totalPages: String(ctx.totalPages),
    pageName: ctx.pageName ?? '',
    projectName: ctx.projectName ?? '',
    date: `${year}-${month}-${day}`,
    dateJP: `${year}年${d.getMonth() + 1}月${d.getDate()}日`,
    year,
    month,
    day,
  };
}

/**
 * Resolve `{{key}}` and `{{key | fallback}}` tokens in `input`.
 *
 * Precedence: recordVariables > customVariables > systemVariables.
 * If a key is undefined and has no fallback, the original `{{...}}` token is
 * preserved verbatim (so unresolved placeholders stay visible and LaTeX braces
 * like `\frac{{a}}{b}` are not corrupted).
 */
export function resolveVariables(input: string, ctx: VariableContext): string {
  if (!input || !input.includes('{{')) return input;

  const systemVars = buildSystemVariables(ctx);
  const customVars = ctx.customVariables ?? {};
  const recordVars = ctx.recordVariables ?? {};

  return input.replace(VARIABLE_TOKEN_RE, (fullMatch, rawKey: string, rawFallback?: string) => {
    const key = rawKey.trim();
    if (!key) return fullMatch;

    let resolved: string | undefined;
    if (Object.prototype.hasOwnProperty.call(recordVars, key)) {
      resolved = recordVars[key];
    } else if (Object.prototype.hasOwnProperty.call(customVars, key)) {
      resolved = customVars[key];
    } else if (Object.prototype.hasOwnProperty.call(systemVars, key)) {
      resolved = systemVars[key];
    }

    if (resolved !== undefined && resolved !== '') {
      return resolved;
    }

    if (rawFallback !== undefined) {
      return rawFallback.trim();
    }

    // Key existed with empty string value and no fallback -> empty string
    if (resolved === '') {
      return '';
    }

    return fullMatch;
  });
}

/** Cut a text into variable tokens and the plain text between them. */
export function splitVariableTokens(input: string): { text: string; isToken: boolean }[] {
  const pieces: { text: string; isToken: boolean }[] = [];
  let last = 0;
  for (const match of input.matchAll(VARIABLE_TOKEN_RE)) {
    if (match.index > last) pieces.push({ text: input.slice(last, match.index), isToken: false });
    pieces.push({ text: match[0], isToken: true });
    last = match.index + match[0].length;
  }
  if (last < input.length) pieces.push({ text: input.slice(last), isToken: false });
  return pieces;
}

/** Extract unique variable keys referenced in a template string. */
export function extractVariableKeys(input: string): string[] {
  if (!input || !input.includes('{{')) return [];
  const keys = new Set<string>();
  let match: RegExpExecArray | null;
  const re = new RegExp(VARIABLE_TOKEN_RE.source, 'g');
  while ((match = re.exec(input)) !== null) {
    const key = match[1].trim();
    if (key) keys.add(key);
  }
  return Array.from(keys);
}

/** Rewrite `{{oldKey}}` / `{{oldKey | fallback}}` tokens to use `newKey`. */
export function renameVariableTokens(input: string, oldKey: string, newKey: string): string {
  if (!input.includes('{{')) return input;
  return input.replace(VARIABLE_TOKEN_RE, (token, rawKey: string, fallback?: string) => {
    if (rawKey.trim() !== oldKey) return token;
    return fallback === undefined ? `{{${newKey}}}` : `{{${newKey} | ${fallback.trim()}}}`;
  });
}

/** Validate a custom variable key (non-empty, no braces/pipes/whitespace). */
export function sanitizeVariableKey(raw: string): string {
  return raw.trim().replace(/[{|}\s]+/g, '_');
}
