import { describe, expect, it } from 'vitest';
import { getRenderElementsForPage } from '../masterPages';
import { DTPElement, Page } from '../../types';

const makeEl = (overrides: Partial<DTPElement>): DTPElement => ({
  id: 'el-1',
  type: 'text',
  x: 0,
  y: 0,
  width: 100,
  height: 50,
  rotation: 0,
  opacity: 1,
  locked: false,
  visible: true,
  pageId: 'page-1',
  ...overrides,
});

describe('getRenderElementsForPage', () => {
  const pages: Page[] = [
    { id: 'master-1', name: 'マスター 1', backgroundColor: '#ffffff', isMaster: true },
    { id: 'page-1', name: 'ページ 1', backgroundColor: '#ffffff' },
    { id: 'page-2', name: 'ページ 2', backgroundColor: '#ffffff' },
  ];

  const elements: DTPElement[] = [
    makeEl({ id: 'm-visible', pageId: 'master-1', visible: true }),
    makeEl({ id: 'm-hidden', pageId: 'master-1', visible: false }),
    makeEl({ id: 'p1-a', pageId: 'page-1', visible: true }),
    makeEl({ id: 'p1-hidden', pageId: 'page-1', visible: false }),
    makeEl({ id: 'p2-a', pageId: 'page-2', visible: true }),
  ];

  it('returns only visible own elements for a master page', () => {
    const result = getRenderElementsForPage(pages[0], pages, elements);
    expect(result.map((e) => e.id)).toEqual(['m-visible']);
    expect(result[0].isMasterElement).toBeUndefined();
    expect(result[0].locked).toBe(false);
  });

  it('prepends visible master elements locked with master-bg- prefix for normal pages', () => {
    const result = getRenderElementsForPage(pages[1], pages, elements);
    expect(result.map((e) => e.id)).toEqual(['master-bg-m-visible', 'p1-a']);
    expect(result[0].isMasterElement).toBe(true);
    expect(result[0].locked).toBe(true);
    expect(result[1].isMasterElement).toBeUndefined();
  });

  it('excludes hidden elements from both master and normal pages', () => {
    const result = getRenderElementsForPage(pages[2], pages, elements);
    expect(result.map((e) => e.id)).toEqual(['master-bg-m-visible', 'p2-a']);
  });
});
