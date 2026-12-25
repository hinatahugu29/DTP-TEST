import { DTPElement, Page, PagePreset, PrintSettings } from '../types';
import { getPageDimensions } from './geometry';

export const DEFAULT_PRINT_SETTINGS: PrintSettings = { bleedMm: 0, cropMarks: false };

/** Space outside the bleed that the crop marks are drawn in. */
const MARKS_MM = 9;

export interface SheetLayout {
  pageW: number;
  pageH: number;
  bleed: number;
  marks: number;
  /** Distance from the sheet's edge to the finished page. */
  offset: number;
  sheetW: number;
  sheetH: number;
  sheetMmW: number;
  sheetMmH: number;
}

/** Size of the paper to output, including bleed and crop marks. */
export const getSheetLayout = (
  preset: PagePreset,
  isLandscape: boolean,
  settings: PrintSettings,
): SheetLayout => {
  const { width: pageW, height: pageH, mmWidth, mmHeight } = getPageDimensions(preset, isLandscape);
  const mmToPx = pageW / mmWidth;
  const marksMm = settings.cropMarks ? MARKS_MM : 0;
  const offsetMm = settings.bleedMm + marksMm;
  const bleed = Math.round(settings.bleedMm * mmToPx);
  const marks = Math.round(marksMm * mmToPx);
  const offset = bleed + marks;
  return {
    pageW,
    pageH,
    bleed,
    marks,
    offset,
    sheetW: pageW + offset * 2,
    sheetH: pageH + offset * 2,
    sheetMmW: mmWidth + offsetMm * 2,
    sheetMmH: mmHeight + offsetMm * 2,
  };
};

export interface BleedIssue {
  element: DTPElement;
  /** Box that would reach the bleed edge, when stretching is harmless. */
  fix: Pick<DTPElement, 'x' | 'y' | 'width' | 'height'> | null;
}

/**
 * Elements that end right at the cut line. If the paper is cut slightly off, a
 * white sliver shows there, so they should continue into the bleed.
 */
export const findBleedIssues = (
  elements: DTPElement[],
  pages: Page[],
  pageW: number,
  pageH: number,
  bleed: number,
): BleedIssue[] => {
  if (bleed <= 0) return [];
  const pageIds = new Set(pages.map((p) => p.id));
  const issues: BleedIssue[] = [];
  for (const el of elements) {
    if (!el.visible || !pageIds.has(el.pageId) || el.rotation % 360 !== 0) continue;
    const paints =
      el.type === 'image' ||
      el.type === 'shape' ||
      (!!el.backgroundColor && el.backgroundColor !== 'transparent');
    if (!paints) continue;

    // Touching the edge (within 1px) or sticking out, but not far enough.
    const short = (outside: number) => outside >= -1 && outside < bleed - 0.5;
    const right = el.x + el.width;
    const bottom = el.y + el.height;
    const x = short(-el.x) ? -bleed : el.x;
    const y = short(-el.y) ? -bleed : el.y;
    const newRight = short(right - pageW) ? pageW + bleed : right;
    const newBottom = short(bottom - pageH) ? pageH + bleed : bottom;
    if (x === el.x && y === el.y && newRight === right && newBottom === bottom) continue;

    const stretchable =
      !el.locked &&
      (el.type === 'image' ||
        (el.type === 'shape' && (el.shapeType ?? 'rectangle') === 'rectangle'));
    issues.push({
      element: el,
      fix: stretchable ? { x, y, width: newRight - x, height: newBottom - y } : null,
    });
  }
  return issues;
};
