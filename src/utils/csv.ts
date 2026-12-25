import { DocumentVariables, MergeData } from '../types';
import { sanitizeVariableKey } from './variables';

/** Decode a CSV file: UTF-8, or Shift_JIS as saved by Japanese Excel. */
export const decodeCsv = (bytes: Uint8Array): string => {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('shift_jis').decode(bytes);
  }
};

/** Split CSV (or tab-separated) text into rows, honouring quoted cells. */
export const parseCsv = (input: string): string[][] => {
  const text = input.replace(/^\uFEFF/, '');
  const firstLine = text.slice(0, text.search(/[\r\n]|$/));
  const delimiter = firstLine.includes('\t') && !firstLine.includes(',') ? '\t' : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endRow = () => {
    row.push(cell);
    if (row.some((c) => c.trim() !== '')) rows.push(row);
    row = [];
    cell = '';
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"' && cell === '') {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      endRow();
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length > 0) endRow();
  return rows;
};

/** Turn rows into merge records; the first row names the columns. */
export const toMergeData = (fileName: string, rows: string[][]): MergeData | null => {
  if (rows.length < 2) return null;
  const columns: string[] = [];
  rows[0].forEach((name, i) => {
    const base = sanitizeVariableKey(name) || `列${i + 1}`;
    let key = base;
    for (let n = 2; columns.includes(key); n++) key = `${base}_${n}`;
    columns.push(key);
  });
  const records = rows.slice(1).map((cells) => {
    const record: DocumentVariables = {};
    columns.forEach((key, i) => (record[key] = cells[i] ?? ''));
    return record;
  });
  return { fileName, columns, records };
};
