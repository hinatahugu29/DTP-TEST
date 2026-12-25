import { describe, expect, it } from 'vitest';
import { displayWidth, isSeparatorRow, isTableRow, splitCells } from '../markdownTable';

describe('markdownTable utilities', () => {
  it('computes display width treating CJK characters as 2 columns', () => {
    expect(displayWidth('abc')).toBe(3);
    expect(displayWidth('あいう')).toBe(6);
    expect(displayWidth('Aあ1')).toBe(4);
  });

  it('identifies table rows and separator rows', () => {
    expect(isTableRow('| a | b |')).toBe(true);
    expect(isTableRow('not a table')).toBe(false);
    expect(isSeparatorRow('| --- | :---: | ---: |')).toBe(true);
    expect(isSeparatorRow('| a | b |')).toBe(false);
  });

  it('splits cells while preserving escaped pipes', () => {
    expect(splitCells('| foo | bar\\|baz | qux |')).toEqual(['foo', 'bar\\|baz', 'qux']);
  });
});
