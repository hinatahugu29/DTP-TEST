import { DTPElement, PagePreset, PRESETS } from '../types';

export interface ElementChange {
  id: string;
  updates: Partial<DTPElement>;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type PageAlignMode = 'left' | 'center' | 'right' | 'top' | 'vcenter' | 'bottom';
export type SelectionAlignMode = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom';

/** Compute pixel and mm page dimensions accounting for orientation. */
export function getPageDimensions(preset: PagePreset, isLandscape: boolean) {
  const dim = PRESETS[preset];
  return {
    width: isLandscape ? dim.height : dim.width,
    height: isLandscape ? dim.width : dim.height,
    mmWidth: isLandscape ? dim.mmHeight : dim.mmWidth,
    mmHeight: isLandscape ? dim.mmWidth : dim.mmHeight,
  };
}

/** Snap a numeric coordinate to a grid step (default 10px). */
export function snapValue(value: number, gridSize = 10): number {
  return Math.round(value / gridSize) * gridSize;
}

/** True when two axis-aligned rectangles overlap with positive area. */
export function rectsIntersect(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

/** Compute the axis-aligned bounding box enclosing all given elements. */
export function getSelectionBounds(elements: DTPElement[]): Rect | null {
  if (elements.length === 0) return null;
  const minX = Math.min(...elements.map((el) => el.x));
  const minY = Math.min(...elements.map((el) => el.y));
  const maxX = Math.max(...elements.map((el) => el.x + el.width));
  const maxY = Math.max(...elements.map((el) => el.y + el.height));
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/** Align unlocked elements relative to the page boundaries and margin. */
export function computePageAlignmentChanges(
  elements: DTPElement[],
  alignment: PageAlignMode,
  preset: PagePreset,
  isLandscape: boolean,
  marginSizeMm: number,
): ElementChange[] {
  const { width: pageW, height: pageH } = getPageDimensions(preset, isLandscape);
  const marginPx = marginSizeMm * (pageW / PRESETS[preset].mmWidth);

  const changes: ElementChange[] = [];
  for (const el of elements) {
    if (el.locked) continue;
    const updates: Partial<DTPElement> = {};
    switch (alignment) {
      case 'left':
        updates.x = marginPx;
        break;
      case 'center':
        updates.x = Math.round((pageW - el.width) / 2);
        break;
      case 'right':
        updates.x = pageW - el.width - marginPx;
        break;
      case 'top':
        updates.y = marginPx;
        break;
      case 'vcenter':
        updates.y = Math.round((pageH - el.height) / 2);
        break;
      case 'bottom':
        updates.y = pageH - el.height - marginPx;
        break;
    }
    changes.push({ id: el.id, updates });
  }
  return changes;
}

/** Align unlocked elements relative to the bounding box of the selection. */
export function computeSelectionAlignmentChanges(
  elements: DTPElement[],
  mode: SelectionAlignMode,
): ElementChange[] {
  if (elements.length < 2) return [];
  const bounds = getSelectionBounds(elements);
  if (!bounds) return [];

  const minX = bounds.x;
  const maxX = bounds.x + bounds.width;
  const minY = bounds.y;
  const maxY = bounds.y + bounds.height;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  return elements
    .filter((el) => !el.locked)
    .map((el) => {
      switch (mode) {
        case 'left':
          return { id: el.id, updates: { x: Math.round(minX) } };
        case 'hcenter':
          return { id: el.id, updates: { x: Math.round(cx - el.width / 2) } };
        case 'right':
          return { id: el.id, updates: { x: Math.round(maxX - el.width) } };
        case 'top':
          return { id: el.id, updates: { y: Math.round(minY) } };
        case 'vcenter':
          return { id: el.id, updates: { y: Math.round(cy - el.height / 2) } };
        case 'bottom':
          return { id: el.id, updates: { y: Math.round(maxY - el.height) } };
      }
    });
}

/** Distribute unlocked elements so their centers are evenly spaced (needs 3+). */
export function computeDistributionChanges(
  elements: DTPElement[],
  axis: 'horizontal' | 'vertical',
): ElementChange[] {
  const items = elements
    .filter((el) => !el.locked)
    .sort((a, b) =>
      axis === 'horizontal'
        ? a.x + a.width / 2 - (b.x + b.width / 2)
        : a.y + a.height / 2 - (b.y + b.height / 2),
    );
  if (items.length < 3) return [];

  const center = (el: DTPElement) =>
    axis === 'horizontal' ? el.x + el.width / 2 : el.y + el.height / 2;
  const firstC = center(items[0]);
  const lastC = center(items[items.length - 1]);
  const step = (lastC - firstC) / (items.length - 1);

  return items.slice(1, -1).map((el, idx) => {
    const targetC = firstC + step * (idx + 1);
    return axis === 'horizontal'
      ? { id: el.id, updates: { x: Math.round(targetC - el.width / 2) } }
      : { id: el.id, updates: { y: Math.round(targetC - el.height / 2) } };
  });
}
