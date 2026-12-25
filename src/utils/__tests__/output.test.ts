import { describe, expect, it } from 'vitest';
import { createDefaultElement } from '../../registry/elementRegistry';
import { DTPElement } from '../../types';
import { decodeCsv, parseCsv, toMergeData } from '../csv';
import { splitTextRuns } from '../japaneseText';
import { findBleedIssues, getSheetLayout } from '../printLayout';

describe('csv', () => {
  it('handles quotes, embedded line breaks, CRLF and a BOM', () => {
    expect(parseCsv('\uFEFF名前,住所\r\n"山田, 太郎","東京都\n""千代田""区"\r\n\r\n佐藤,\r\n')).toEqual([
      ['名前', '住所'],
      ['山田, 太郎', '東京都\n"千代田"区'],
      ['佐藤', ''],
    ]);
  });

  it('reads files saved as Shift_JIS by Excel', () => {
    expect(decodeCsv(new Uint8Array([0x8e, 0x52, 0x93, 0x63]))).toBe('山田');
    expect(decodeCsv(new TextEncoder().encode('山田'))).toBe('山田');
  });

  it('makes unique, usable column names and fills short rows', () => {
    const data = toMergeData('a.csv', [['氏 名', '', '氏 名'], ['山田']]);
    expect(data?.columns).toEqual(['氏_名', '列2', '氏_名_2']);
    expect(data?.records).toEqual([{ 氏_名: '山田', 列2: '', 氏_名_2: '' }]);
    expect(toMergeData('a.csv', [['氏名']])).toBeNull();
  });
});

describe('splitTextRuns', () => {
  it('recognises ruby only with the leading bar', () => {
    expect(splitTextRuns('第一章《序》｜組版《くみはん》です')).toEqual([
      { kind: 'text', text: '第一章《序》' },
      { kind: 'ruby', base: '組版', ruby: 'くみはん' },
      { kind: 'text', text: 'です' },
    ]);
  });

  it('sets lone digit pairs upright in vertical text only', () => {
    expect(splitTextRuns('12月2026年', true)).toEqual([
      { kind: 'upright', text: '12' },
      { kind: 'text', text: '月2026年' },
    ]);
    expect(splitTextRuns('12月')).toEqual([{ kind: 'text', text: '12月' }]);
  });
});

describe('print layout', () => {
  const sheet = getSheetLayout('A4', false, { bleedMm: 3, cropMarks: true });
  const make = (rect: Partial<DTPElement>) =>
    createDefaultElement({
      type: 'shape',
      pageId: 'p1',
      pageWidth: sheet.pageW,
      pageHeight: sheet.pageH,
      snapToGrid: false,
      shapeType: 'rectangle',
      overrides: rect,
    });
  const issues = (el: DTPElement) =>
    findBleedIssues(
      [el],
      [{ id: 'p1', name: '1', backgroundColor: '#fff' }],
      sheet.pageW,
      sheet.pageH,
      sheet.bleed,
    );

  it('leaves the page size alone without bleed or marks', () => {
    expect(getSheetLayout('A4', false, { bleedMm: 0, cropMarks: false })).toMatchObject({
      sheetW: 794,
      sheetH: 1123,
      sheetMmW: 210,
      offset: 0,
    });
    expect(sheet.sheetMmW).toBe(234);
  });

  it('stretches elements that stop at the cut line', () => {
    const [issue] = issues(make({ x: 0, y: 0, width: 794, height: 200 }));
    expect(issue.fix).toEqual({ x: -11, y: -11, width: 816, height: 211 });
    expect(issues(make({ x: -11, y: -11, width: 816, height: 211 }))).toEqual([]);
    expect(issues(make({ x: 50, y: 50, width: 100, height: 100 }))).toEqual([]);
  });

  it('reports but does not offer to stretch locked elements', () => {
    expect(issues(make({ x: 0, y: 50, width: 50, height: 50, locked: true }))[0].fix).toBeNull();
  });
});
