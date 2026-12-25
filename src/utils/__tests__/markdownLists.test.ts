import { describe, expect, it } from 'vitest';
import { ListWriter, parseListItem } from '../markdownLists';

const render = (source: string): string => {
  const writer = new ListWriter();
  const html = source
    .split('\n')
    .map((line) => {
      const item = parseListItem(line)!;
      return writer.add(item, item.text);
    })
    .join('');
  return (html + writer.close()).replace(/ class="[^"]*"/g, '');
};

describe('markdown lists', () => {
  it('nests by indentation and keeps numbering across nested items', () => {
    expect(render('1. a\n   * x\n   * y\n2. b')).toBe(
      '<ol><li>a<ul><li>x</li><li>y</li></ul></li><li>b</li></ol>',
    );
  });

  it('closes several levels at once', () => {
    expect(render('- a\n  - b\n    - c\n- d')).toBe(
      '<ul><li>a<ul><li>b<ul><li>c</li></ul></li></ul></li><li>d</li></ul>',
    );
  });

  it('starts a new list when the marker type changes, and honours the start number', () => {
    expect(render('- a\n3. b')).toBe('<ul><li>a</li></ul><ol start="3"><li>b</li></ol>');
  });

  it('does not mistake emphasis or rules for items', () => {
    expect(parseListItem('*斜体*')).toBeNull();
    expect(parseListItem('---')).toBeNull();
    expect(parseListItem('2024年')).toBeNull();
  });
});
