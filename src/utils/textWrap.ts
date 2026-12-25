import { DTPElement } from '../types';

export interface WrapFloat {
  side: 'left' | 'right';
  width: number;
  height: number;
  /** CSS `shape-outside` value tracing the obstacles on this side. */
  shape: string;
}

interface Obstacle {
  top: number;
  bottom: number;
  /** How far the obstacle reaches into the text from its side. */
  reach: number;
}

/**
 * Compute the invisible floats that make an element's text flow around the
 * images and shapes overlapping it.
 *
 * There is at most one float per side, starting at the top of the text and
 * outlining every obstacle there. Separate floats per obstacle would push each
 * other around instead of staying where the images are. Text runs along the
 * wider side of each obstacle; CSS floats cannot split a line around both.
 */
export function computeWrapFloats(el: DTPElement, allElements: DTPElement[]): WrapFloat[] {
  // Floats are positioned in the content box, inside padding and border.
  const border = el.borderStyle && el.borderStyle !== 'none' ? el.borderWidth || 0 : 0;
  const inset = (el.padding || 0) + border;
  const left = el.x + inset;
  const top = el.y + inset;
  const width = el.width - inset * 2;
  const height = el.height - inset * 2;

  const sides: Record<WrapFloat['side'], Obstacle[]> = { left: [], right: [] };
  for (const other of allElements) {
    if (other.id === el.id || other.pageId !== el.pageId || !other.visible) continue;
    if (other.type !== 'image' && other.type !== 'shape') continue;

    const x1 = Math.max(0, other.x - left);
    const x2 = Math.min(width, other.x + other.width - left);
    const y1 = Math.max(0, other.y - top);
    const y2 = Math.min(height, other.y + other.height - top);
    if (x1 >= x2 || y1 >= y2) continue;

    const side = x1 <= width - x2 ? 'left' : 'right';
    sides[side].push({ top: y1, bottom: y2, reach: side === 'left' ? x2 : width - x1 });
  }

  return (['left', 'right'] as const)
    .filter((side) => sides[side].length > 0)
    .map((side) => {
      const obstacles = sides[side];
      const floatWidth = Math.max(...obstacles.map((o) => o.reach));
      const floatHeight = Math.max(...obstacles.map((o) => o.bottom));
      const toX = (reach: number) => (side === 'left' ? reach : floatWidth - reach);

      const edges = [...new Set([0, ...obstacles.flatMap((o) => [o.top, o.bottom])])].sort(
        (a, b) => a - b,
      );
      const points: [number, number][] = [[toX(0), 0]];
      for (let i = 0; i < edges.length - 1; i++) {
        const reach = Math.max(
          0,
          ...obstacles
            .filter((o) => o.top <= edges[i] && o.bottom >= edges[i + 1])
            .map((o) => o.reach),
        );
        points.push([toX(reach), edges[i]], [toX(reach), edges[i + 1]]);
      }
      points.push([toX(0), floatHeight]);

      return {
        side,
        width: floatWidth,
        height: floatHeight,
        shape: `polygon(${points.map(([x, y]) => `${x}px ${y}px`).join(', ')})`,
      };
    });
}
