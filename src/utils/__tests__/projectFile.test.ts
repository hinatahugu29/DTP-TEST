import { describe, expect, it } from 'vitest';
import { toFileStem } from '../fileOutput';
import { parseProjectFile } from '../projectFile';

const page = { id: 'p1', name: 'ページ 1', backgroundColor: '#ffffff' };
const element = { id: 'e1', type: 'text', pageId: 'p1', x: 0, y: 0, width: 10, height: 10, rotation: 0, opacity: 1, locked: false, visible: true };

describe('parseProjectFile', () => {
  it('accepts a valid project, filling in output defaults', () => {
    const parsed = parseProjectFile({ projectName: 'A', preset: 'Square', isLandscape: true, pages: [page], elements: [element], variables: { a: '1' } });
    expect(parsed).toEqual({ projectName: 'A', preset: 'Square', isLandscape: true, pages: [page], elements: [element], variables: { a: '1' }, textStyles: undefined, printSettings: { bleedMm: 0, cropMarks: false } });
  });

  it('rejects files without usable pages', () => {
    expect(parseProjectFile(null)).toBeNull();
    expect(parseProjectFile({ pages: 'x', elements: [] })).toBeNull();
    expect(parseProjectFile({ pages: [], elements: [] })).toBeNull();
    expect(parseProjectFile({ pages: [{ ...page, isMaster: true }], elements: [] })).toBeNull();
  });

  it('falls back on an unknown preset and drops broken elements', () => {
    const parsed = parseProjectFile({ preset: 'toString', pages: [page], elements: [element, null, { id: 'x' }] });
    expect(parsed?.preset).toBe('A4');
    expect(parsed?.elements).toHaveLength(1);
  });

  it('renames repeated element ids and keeps links on the first one', () => {
    const second = { ...element, y: 20 };
    const head = { ...element, id: 'h', nextFrameId: 'e1' };
    const parsed = parseProjectFile({ pages: [page], elements: [head, element, second] });
    expect(parsed?.elements.map((el) => el.id)).toEqual(['h', 'e1', 'e1-2']);
    expect(parsed?.elements[0].nextFrameId).toBe('e1');
  });
});

describe('toFileStem', () => {
  it('removes path separators and other illegal characters', () => {
    expect(toFileStem('学術用 CV / レジュメ')).toBe('学術用_cv_レジュメ');
    expect(toFileStem(' ../a:b? ')).toBe('a_b');
    expect(toFileStem('///')).toBe('untitled');
  });
});
