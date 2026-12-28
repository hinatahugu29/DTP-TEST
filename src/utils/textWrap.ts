import { DTPElement } from '../types';

export interface WrapFloat {
  /** End of the lines it sits at. In vertical text left is the top. */
  side: 'left' | 'right';
  width: number;
  height: number;
  /** CSS `shape-outside` value tracing the obstacles on this side. */
  shape: string;
}

type Point = [number, number];

interface Obstacle {
  points: Point[];
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Default space between text and image when wrapping is switched on. */
export const DEFAULT_WRAP_GAP = 8;

/** Height of the steps a slanted or curved outline is cut into. */
const STEP = 4;

const STAR: Point[] = (
  [[12, 2], [15, 9], [22, 9], [17, 14], [19, 21], [12, 17], [5, 21], [7, 14], [2, 9], [9, 9]] as Point[]
).map(([x, y]) => [x / 24, y / 24]);

const CIRCLE: Point[] = Array.from({ length: 64 }, (_, i) => {
  const angle = (i / 64) * Math.PI * 2;
  return [0.5 + Math.cos(angle) / 2, 0.5 + Math.sin(angle) / 2];
});

/** Outline in fractions of the element's box, matching `renderShape`. */
const outline = (el: DTPElement): Point[] => {
  if (el.type === 'shape') {
    if (el.shapeType === 'circle') return CIRCLE;
    if (el.shapeType === 'triangle') return [[0.5, 0], [1, 1], [0, 1]];
    if (el.shapeType === 'star') return STAR;
  }
  return [[0, 0], [1, 0], [1, 1], [0, 1]];
};

const rotateAround = ([x, y]: Point, [cx, cy]: Point, deg: number): Point => {
  if (deg % 360 === 0) return [x, y];
  const rad = (deg * Math.PI) / 180;
  const dx = x - cx;
  const dy = y - cy;
  return [cx + dx * Math.cos(rad) - dy * Math.sin(rad), cy + dx * Math.sin(rad) + dy * Math.cos(rad)];
};

const centre = (el: DTPElement): Point => [el.x + el.width / 2, el.y + el.height / 2];

/** Horizontal extent of an outline between two heights, or null if it isn't there. */
const extentBetween = (points: Point[], from: number, to: number): [number, number] | null => {
  // Touching a band's edge doesn't count as being inside it.
  const lo = from + 1e-6;
  const hi = to - 1e-6;
  let min = Infinity;
  let max = -Infinity;
  points.forEach(([x1, y1], i) => {
    const [x2, y2] = points[(i + 1) % points.length];
    if (Math.max(y1, y2) < lo || Math.min(y1, y2) > hi) return;
    const xAt = (y: number) => (y1 === y2 ? x1 : x1 + ((x2 - x1) * (y - y1)) / (y2 - y1));
    const clamp = (y: number) => Math.min(hi, Math.max(lo, y));
    const xs = y1 === y2 ? [x1, x2] : [xAt(clamp(y1)), xAt(clamp(y2))];
    min = Math.min(min, ...xs);
    max = Math.max(max, ...xs);
  });
  return min <= max ? [min, max] : null;
};

/**
 * Compute the invisible floats that make an element's text flow around the
 * images and shapes overlapping it, following their outline and rotation and
 * keeping `wrapGap` clear around them.
 *
 * There is at most one float per side, starting at the top of the text and
 * outlining every obstacle there. Separate floats per obstacle would push each
 * other around instead of staying where the images are. Text runs along the
 * wider side of each obstacle; CSS floats cannot split a line around both.
 *
 * Everything is worked out as if lines ran left to right and followed each
 * other downwards. Vertical text is turned that way first and back at the end.
 */
export function computeWrapFloats(el: DTPElement, allElements: DTPElement[]): WrapFloat[] {
  // Floats are positioned in the content box, inside padding and border.
  const border = el.borderStyle && el.borderStyle !== 'none' ? el.borderWidth || 0 : 0;
  const inset = (el.padding || 0) + border;
  const left = el.x + inset;
  const top = el.y + inset;
  const boxWidth = el.width - inset * 2;
  const boxHeight = el.height - inset * 2;
  const vertical = el.type === 'text' && el.writingMode === 'vertical';
  const width = vertical ? boxHeight : boxWidth;
  const height = vertical ? boxWidth : boxHeight;
  const gap = el.wrapGap ?? 0;

  const sides: Record<WrapFloat['side'], Obstacle[]> = { left: [], right: [] };
  for (const other of allElements) {
    if (other.id === el.id || other.pageId !== el.pageId || !other.visible) continue;
    if (other.type !== 'image' && other.type !== 'shape') continue;

    const points = outline(other).map(([fx, fy]): Point => {
      const onPage = rotateAround(
        [other.x + fx * other.width, other.y + fy * other.height],
        centre(other),
        other.rotation || 0,
      );
      const [x, y] = rotateAround(onPage, centre(el), -(el.rotation || 0));
      return vertical ? [y - top, left + boxWidth - x] : [x - left, y - top];
    });
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    const box = {
      left: Math.min(...xs),
      right: Math.max(...xs),
      top: Math.min(...ys),
      bottom: Math.max(...ys),
    };
    // Only what actually overlaps the text is wrapped, whatever the gap.
    if (box.left >= width || box.right <= 0 || box.top >= height || box.bottom <= 0) continue;

    const side = Math.max(0, box.left) <= width - Math.min(width, box.right) ? 'left' : 'right';
    sides[side].push({ points, ...box });
  }

  return (['left', 'right'] as const).flatMap((side) => {
    const obstacles = sides[side];
    if (obstacles.length === 0) return [];

    const clampY = (y: number) => Math.min(height, Math.max(0, y));
    const cuts = new Set([0]);
    for (const o of obstacles) {
      const from = clampY(o.top - gap);
      const to = clampY(o.bottom + gap);
      for (let y = from; y < to; y += STEP) cuts.add(y);
      cuts.add(to);
      for (const [, y] of o.points) cuts.add(clampY(y - gap)).add(clampY(y + gap));
    }
    const edges = [...cuts].sort((a, b) => a - b);

    // How far the obstacles reach into the text from this side, band by band.
    const bands: { from: number; to: number; reach: number }[] = [];
    for (let i = 0; i < edges.length - 1; i++) {
      let reach = 0;
      for (const o of obstacles) {
        const extent = extentBetween(o.points, edges[i] - gap, edges[i + 1] + gap);
        if (!extent) continue;
        const into = side === 'left' ? extent[1] + gap : width - extent[0] + gap;
        reach = Math.max(reach, Math.min(width, into));
      }
      const last = bands[bands.length - 1];
      if (last && Math.abs(last.reach - reach) < 0.01) last.to = edges[i + 1];
      else bands.push({ from: edges[i], to: edges[i + 1], reach });
    }

    const floatWidth = Math.max(0, ...bands.map((b) => b.reach));
    if (floatWidth === 0) return [];
    const floatHeight = edges[edges.length - 1];
    const toX = (reach: number) => (side === 'left' ? reach : floatWidth - reach);
    const outlinePoints: Point[] = [
      [toX(0), 0],
      ...bands.flatMap((b): Point[] => [[toX(b.reach), b.from], [toX(b.reach), b.to]]),
      [toX(0), floatHeight],
    ];
    const shapePoints = vertical
      ? outlinePoints.map(([x, y]): Point => [floatHeight - y, x])
      : outlinePoints;
    const px = (n: number) => `${Math.round(n * 100) / 100}px`;

    return [
      {
        side,
        width: vertical ? floatHeight : floatWidth,
        height: vertical ? floatWidth : floatHeight,
        shape: `polygon(${shapePoints.map(([x, y]) => `${px(x)} ${px(y)}`).join(', ')})`,
      },
    ];
  });
}
