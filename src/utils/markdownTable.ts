/**
 * Markdown table helpers for the Inspector's Markdown editor.
 *
 * Everything here works on the raw Markdown text plus a caret offset, and
 * returns the new text together with the selection to restore — so the caller
 * (Inspector) only has to push the text through onUpdateElement and re-apply
 * the selection on the textarea.
 */

/** Text plus the selection to restore after applying it. */
export interface EditResult {
  text: string;
  start: number;
  end: number;
}

// Ranges that occupy two columns in a monospace font. Without this, tables
// containing Japanese text look badly misaligned in the source view even
// though every cell is padded to the same character count.
const WIDE_CHAR =
  /[ᄀ-ᅟ⺀-〾ぁ-㏿㐀-䶿一-鿿ꀀ-꓏가-힣豈-﫿︐-︙︰-﹯＀-｠￠-￦]/;

/** Monospace display width, counting full-width (CJK) characters as 2. */
export const displayWidth = (s: string): number =>
  Array.from(s).reduce((w, ch) => w + (WIDE_CHAR.test(ch) ? 2 : 1), 0);

/** Offsets of every `|` that is not escaped as `\|`. */
const pipeIndices = (s: string): number[] => {
  const out: number[] = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '|' && (i === 0 || s[i - 1] !== '\\')) out.push(i);
  }
  return out;
};

/** A line is treated as a table row when it both starts and ends with `|`. */
export const isTableRow = (line: string): boolean => {
  const t = line.trim();
  return t.length >= 2 && t.startsWith('|') && t.endsWith('|');
};

/** Cell contents of a table row, trimmed. Escaped pipes stay inside cells. */
export const splitCells = (line: string): string[] => {
  const t = line.trim();
  const pipes = pipeIndices(t);
  const cells: string[] = [];
  for (let i = 0; i < pipes.length - 1; i++) {
    cells.push(t.slice(pipes[i] + 1, pipes[i + 1]).trim());
  }
  return cells;
};

export type Align = 'left' | 'center' | 'right';

const isSeparatorCells = (cells: string[]): boolean =>
  cells.length > 0 && cells.every((c) => /^:?-+:?$/.test(c));

/** True when the line is a table separator row (`| --- | :---: |`). */
export const isSeparatorRow = (line: string): boolean =>
  isTableRow(line) && isSeparatorCells(splitCells(line));

const parseAlign = (cell: string): Align => {
  const left = cell.startsWith(':');
  const right = cell.endsWith(':');
  if (left && right) return 'center';
  if (right) return 'right';
  return 'left';
};

/** Pad `cell` to `width` display columns according to `align`. */
const pad = (cell: string, width: number, align: Align): string => {
  const space = Math.max(0, width - displayWidth(cell));
  if (align === 'right') return ' '.repeat(space) + cell;
  if (align === 'center') {
    const left = Math.floor(space / 2);
    return ' '.repeat(left) + cell + ' '.repeat(space - left);
  }
  return cell + ' '.repeat(space);
};

const separatorCell = (width: number, align: Align): string => {
  if (align === 'center') return ':' + '-'.repeat(Math.max(1, width - 2)) + ':';
  if (align === 'right') return '-'.repeat(Math.max(2, width - 1)) + ':';
  return '-'.repeat(Math.max(3, width));
};

/** Re-align one run of consecutive table rows. */
const formatBlock = (block: string[]): string[] => {
  const rows = block.map(splitCells);
  const sepIdx = rows.findIndex(isSeparatorCells);
  const colCount = Math.max(...rows.map((r) => r.length));

  const aligns: Align[] = [];
  for (let c = 0; c < colCount; c++) {
    aligns.push(sepIdx >= 0 ? parseAlign(rows[sepIdx][c] ?? '') : 'left');
  }

  const widths: number[] = [];
  for (let c = 0; c < colCount; c++) {
    let w = 3; // `---` is the shortest legal separator cell
    rows.forEach((cells, r) => {
      if (r === sepIdx) return;
      w = Math.max(w, displayWidth(cells[c] ?? ''));
    });
    widths.push(w);
  }

  return rows.map((cells, r) => {
    const rendered: string[] = [];
    for (let c = 0; c < colCount; c++) {
      rendered.push(
        r === sepIdx
          ? separatorCell(widths[c], aligns[c])
          : pad(cells[c] ?? '', widths[c], aligns[c])
      );
    }
    return `| ${rendered.join(' | ')} |`;
  });
};

/**
 * Re-align every table in the document so the pipes line up. Non-table lines
 * are returned untouched.
 */
export const formatMarkdownTables = (text: string): string => {
  const lines = text.split('\n');
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    if (!isTableRow(lines[i])) {
      out.push(lines[i]);
      i++;
      continue;
    }
    let j = i;
    while (j < lines.length && isTableRow(lines[j])) j++;
    out.push(...formatBlock(lines.slice(i, j)));
    i = j;
  }
  return out.join('\n');
};

/** A blank table skeleton with placeholder headers, already aligned. */
export const createTableSnippet = (rows: number, cols: number): string => {
  const header = Array.from({ length: cols }, (_, i) => `見出し${i + 1}`);
  const body = Array.from({ length: rows }, () => Array.from({ length: cols }, () => ''));
  const lines = [
    `| ${header.join(' | ')} |`,
    `| ${header.map(() => '---').join(' | ')} |`,
    ...body.map((r) => `| ${r.join(' | ')} |`),
  ];
  return formatMarkdownTables(lines.join('\n'));
};

/** Pipes inside cell text would split the row — escape them. */
export const escapeCellText = (s: string): string => s.replace(/\|/g, '\\|');

// --- caret-aware navigation ------------------------------------------------

interface LineInfo {
  start: number;
  end: number;
  text: string;
  index: number;
}

const lineAt = (text: string, caret: number): LineInfo => {
  const start = text.lastIndexOf('\n', Math.max(0, caret - 1)) + 1;
  const nl = text.indexOf('\n', caret);
  const end = nl === -1 ? text.length : nl;
  const index = text.slice(0, start).split('\n').length - 1;
  return { start, end, text: text.slice(start, end), index };
};

/** Selection covering the trimmed content of cell `n` of a table line. */
const cellSelection = (
  lineStart: number,
  line: string,
  n: number
): { start: number; end: number } | null => {
  const pipes = pipeIndices(line);
  if (n < 0 || n >= pipes.length - 1) return null;
  const rawStart = pipes[n] + 1;
  const rawEnd = pipes[n + 1];
  const raw = line.slice(rawStart, rawEnd);
  if (raw.trim() === '') {
    // Empty cell: sit just inside the pipe rather than selecting the padding.
    const at = lineStart + rawStart + Math.min(1, raw.length);
    return { start: at, end: at };
  }
  const lead = raw.length - raw.trimStart().length;
  const trail = raw.length - raw.trimEnd().length;
  return {
    start: lineStart + rawStart + lead,
    end: lineStart + rawEnd - trail,
  };
};

/** Index of the cell the caret sits in, or -1 when the line has no cells. */
const cellIndexAt = (lineStart: number, line: string, caret: number): number => {
  const pipes = pipeIndices(line);
  if (pipes.length < 2) return -1;
  const offset = caret - lineStart;
  for (let n = 0; n < pipes.length - 1; n++) {
    if (offset <= pipes[n + 1]) return n;
  }
  return pipes.length - 2;
};

/** An empty row with the same number of columns as `line`. */
const blankRowLike = (line: string): string =>
  `| ${splitCells(line).map(() => '').join(' | ')} |`;

/**
 * Re-align after inserting a row, then select the first cell of the row at
 * `rowIndex`. Formatting keeps the line count, so the index stays valid — and
 * re-running it here is what keeps columns aligned as the table grows.
 */
const finishRowInsert = (nextText: string, rowIndex: number): EditResult | null => {
  const formatted = formatMarkdownTables(nextText);
  const lines = formatted.split('\n');
  const rowStart = lines.slice(0, rowIndex).reduce((n, l) => n + l.length + 1, 0);
  const sel = cellSelection(rowStart, lines[rowIndex] ?? '', 0);
  return sel ? { text: formatted, ...sel } : null;
};

/**
 * Tab / Shift+Tab: move the caret to the next (or previous) cell, skipping the
 * separator row. Tab in the last cell of the last row appends a new row.
 * Returns null when the caret is not inside a table.
 */
export const moveToAdjacentCell = (
  text: string,
  caret: number,
  dir: 1 | -1
): EditResult | null => {
  const line = lineAt(text, caret);
  if (!isTableRow(line.text)) return null;

  const cells = splitCells(line.text);
  const current = cellIndexAt(line.start, line.text, caret);
  if (current === -1) return null;

  const target = current + dir;
  if (target >= 0 && target < cells.length) {
    const sel = cellSelection(line.start, line.text, target);
    return sel ? { text, ...sel } : null;
  }

  // Walk to the neighbouring table row, skipping separator rows.
  const lines = text.split('\n');
  let r = line.index + dir;
  while (r >= 0 && r < lines.length && isTableRow(lines[r]) && isSeparatorRow(lines[r])) {
    r += dir;
  }

  if (r >= 0 && r < lines.length && isTableRow(lines[r])) {
    const rowStart = lines.slice(0, r).reduce((n, l) => n + l.length + 1, 0);
    const rowCells = splitCells(lines[r]);
    const sel = cellSelection(rowStart, lines[r], dir === 1 ? 0 : rowCells.length - 1);
    return sel ? { text, ...sel } : null;
  }

  // Tab past the last row: grow the table by one row.
  if (dir === 1) {
    const insertAt = line.end;
    const next = text.slice(0, insertAt) + '\n' + blankRowLike(line.text) + text.slice(insertAt);
    return finishRowInsert(next, line.index + 1);
  }
  return null;
};

/**
 * Enter inside a table: add the next data row instead of a bare newline.
 * When the current row is already empty, Enter leaves the table instead —
 * the row is dropped and a plain empty line takes its place.
 */
export const insertRowBelow = (text: string, caret: number): EditResult | null => {
  const line = lineAt(text, caret);
  if (!isTableRow(line.text) || isSeparatorRow(line.text)) return null;

  const cells = splitCells(line.text);
  const isEmptyRow = cells.every((c) => c === '');
  const isHeader = (() => {
    const lines = text.split('\n');
    return isTableRow(lines[line.index + 1] ?? '') && isSeparatorRow(lines[line.index + 1] ?? '');
  })();

  if (isEmptyRow && !isHeader) {
    // Escape hatch: replace the empty row with a blank line and step out.
    const next = text.slice(0, line.start) + '\n' + text.slice(line.end);
    return { text: next, start: line.start + 1, end: line.start + 1 };
  }

  // On the header row the separator comes next, so insert after it.
  const lines = text.split('\n');
  const afterIdx = isHeader ? line.index + 1 : line.index;
  const insertAt = lines.slice(0, afterIdx + 1).reduce((n, l) => n + l.length + 1, 0) - 1;

  const next =
    text.slice(0, insertAt) + '\n' + blankRowLike(lines[afterIdx]) + text.slice(insertAt);
  return finishRowInsert(next, afterIdx + 1);
};
