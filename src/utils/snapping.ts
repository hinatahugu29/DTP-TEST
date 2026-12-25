import { Rect } from './geometry';

/** A line or measured gap shown while dragging, in page coordinates. */
export interface Guide {
  /** Vertical line at x, or horizontal line at y. */
  x?: number;
  y?: number;
  type: 'page' | 'margin' | 'element' | 'gap';
  /** For `gap`: the measured stretch along the other axis of the line. */
  from?: number;
  to?: number;
}

export interface SnapContext {
  others: Rect[];
  pageW: number;
  pageH: number;
  marginPx: number;
  /** Bleed around the page; its outer edge is a snap target when non-zero. */
  bleedPx?: number;
  threshold?: number;
}

export interface SnapLine {
  val: number;
  type: 'page' | 'margin' | 'element';
}

export const SNAP_THRESHOLD = 6;

type Axis = 'x' | 'y';

const start = (r: Rect, axis: Axis) => r[axis];
const size = (r: Rect, axis: Axis) => (axis === 'x' ? r.width : r.height);
const end = (r: Rect, axis: Axis) => start(r, axis) + size(r, axis);

/** Every line an edge can stick to along one axis. */
export function snapLines(ctx: SnapContext, axis: Axis): SnapLine[] {
  const length = axis === 'x' ? ctx.pageW : ctx.pageH;
  const bleed = ctx.bleedPx ?? 0;
  return [
    { val: 0, type: 'page' },
    { val: length / 2, type: 'page' },
    { val: length, type: 'page' },
    ...(bleed > 0
      ? [
          { val: -bleed, type: 'page' as const },
          { val: length + bleed, type: 'page' as const },
        ]
      : []),
    { val: ctx.marginPx, type: 'margin' },
    { val: length - ctx.marginPx, type: 'margin' },
    ...ctx.others.flatMap((o) => [
      { val: start(o, axis), type: 'element' as const },
      { val: start(o, axis) + size(o, axis) / 2, type: 'element' as const },
      { val: end(o, axis), type: 'element' as const },
    ]),
  ];
}

/** Closest line within the threshold; page lines come first on a tie. */
export function nearestLine(
  value: number,
  lines: SnapLine[],
  threshold = SNAP_THRESHOLD,
): SnapLine | null {
  let best: SnapLine | null = null;
  for (const line of lines) {
    const distance = Math.abs(value - line.val);
    if (distance < threshold && (!best || distance < Math.abs(value - best.val))) best = line;
  }
  return best;
}

interface GapSnap {
  pos: number;
  gaps: { from: number; to: number }[];
}

/** Positions at which `rect` would be evenly spaced with two of its neighbours. */
function gapSnaps(rect: Rect, others: Rect[], axis: Axis): GapSnap[] {
  const cross: Axis = axis === 'x' ? 'y' : 'x';
  const row = others
    .filter((o) => start(o, cross) < end(rect, cross) && end(o, cross) > start(rect, cross))
    .sort((a, b) => start(a, axis) - start(b, axis));
  const length = size(rect, axis);

  const snaps: GapSnap[] = [];
  for (let i = 0; i < row.length - 1; i++) {
    const aEnd = end(row[i], axis);
    const bStart = start(row[i + 1], axis);
    const gap = bStart - aEnd;
    if (gap <= 0) continue;

    const own = { from: aEnd, to: bStart };
    if (gap > length) {
      const pos = aEnd + (gap - length) / 2;
      snaps.push({ pos, gaps: [{ from: aEnd, to: pos }, { from: pos + length, to: bStart }] });
    }
    const after = end(row[i + 1], axis);
    snaps.push({ pos: after + gap, gaps: [own, { from: after, to: after + gap }] });
    const before = start(row[i], axis);
    snaps.push({ pos: before - gap - length, gaps: [{ from: before - gap, to: before }, own] });
  }
  return snaps;
}

function snapAxis(rect: Rect, ctx: SnapContext, axis: Axis): { pos: number | null; guides: Guide[] } {
  const threshold = ctx.threshold ?? SNAP_THRESHOLD;
  const origin = start(rect, axis);
  const length = size(rect, axis);
  const lines = snapLines(ctx, axis);
  const anchors = [0, length / 2, length];

  let pos: number | null = null;
  let distance = threshold;
  for (const anchor of anchors) {
    const line = nearestLine(origin + anchor, lines, threshold);
    if (line && Math.abs(origin + anchor - line.val) < distance) {
      pos = line.val - anchor;
      distance = Math.abs(origin - pos);
    }
  }
  const spacing = gapSnaps(rect, ctx.others, axis);
  for (const snap of spacing) {
    if (Math.abs(origin - snap.pos) < distance) {
      pos = snap.pos;
      distance = Math.abs(origin - snap.pos);
    }
  }
  if (pos === null) return { pos, guides: [] };

  // Show everything that holds at the final position, not just what won.
  const at = pos;
  const near = (a: number, b: number) => Math.abs(a - b) < 0.5;
  const guides: Guide[] = [];
  for (const anchor of anchors) {
    const line = lines.find((l) => near(l.val, at + anchor));
    if (line) guides.push({ [axis]: line.val, type: line.type });
  }
  const even = spacing.find((s) => near(s.pos, at));
  if (even) {
    const cross: Axis = axis === 'x' ? 'y' : 'x';
    const middle = start(rect, cross) + size(rect, cross) / 2;
    for (const { from, to } of even.gaps) guides.push({ [cross]: middle, type: 'gap', from, to });
  }
  return { pos, guides };
}

/** Snap a moving box to nearby lines and to even spacing, per axis. */
export function snapMove(
  rect: Rect,
  ctx: SnapContext,
): { x: number | null; y: number | null; guidesX: Guide[]; guidesY: Guide[] } {
  const x = snapAxis(rect, ctx, 'x');
  const y = snapAxis(rect, ctx, 'y');
  return { x: x.pos, y: y.pos, guidesX: x.guides, guidesY: y.guides };
}
