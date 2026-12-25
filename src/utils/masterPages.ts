import { DTPElement, Page } from '../types';

// An element flagged as coming from a master page (rendered behind normal
// elements, non-interactive). The `master-bg-` id prefix is the downstream
// signal used by the Canvas to make it non-selectable / locked.
export type RenderElement = DTPElement & { isMasterElement?: boolean };

/**
 * Compute the ordered list of elements to render for a given page.
 *
 * - Master pages render only their own elements.
 * - Normal pages render every master page's elements first (behind), cloned
 *   with a `master-bg-` id and locked, then the page's own elements on top.
 *
 * Shared by the on-screen Canvas and the print/export container so master-page
 * content appears identically in the editor and in exported PDF/PNG.
 */
export const getRenderElementsForPage = (
  page: Page,
  pages: Page[],
  elements: DTPElement[],
): RenderElement[] => {
  if (page.isMaster) {
    return elements.filter((el) => el.pageId === page.id && el.visible);
  }

  const masterPages = pages.filter((p) => p.isMaster);
  const masterElements: RenderElement[] = elements
    .filter((el) => masterPages.some((mp) => mp.id === el.pageId) && el.visible)
    .map((el) => ({
      ...el,
      id: `master-bg-${el.id}`,
      locked: true,
      isMasterElement: true,
    }));
  const normalElements = elements.filter((el) => el.pageId === page.id && el.visible);
  return [...masterElements, ...normalElements];
};
