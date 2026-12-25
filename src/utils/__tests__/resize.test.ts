import { describe, expect, it } from 'vitest';
import { Rect, resizeRect, resizeRotatedRect, rotationFromPointer, snapResizedEdges } from '../geometry';

const start = { x: 203, y: 307, width: 253, height: 123 };

describe('rotationFromPointer', () => {
  it('treats straight up as 0 degrees and turns clockwise', () => {
    expect(rotationFromPointer(0, -50)).toBe(0);
    expect(rotationFromPointer(50, 0)).toBe(90);
    expect(rotationFromPointer(0, 50)).toBe(180);
    expect(rotationFromPointer(-50, 0)).toBe(270);
  });

  it('snaps to steps and never returns 360', () => {
    expect(rotationFromPointer(-2, -50, 15)).toBe(0);
    expect(rotationFromPointer(50, -50, 15)).toBe(45);
  });
});

describe('resizing', () => {
  it('grid snapping leaves the untouched axis and edges alone', () => {
    const east = snapResizedEdges(resizeRect(start, 'e', 31, 9), 'e', { x: true, y: true });
    expect(east).toEqual({ x: 203, y: 307, width: 287, height: 123 });

    const west = snapResizedEdges(resizeRect(start, 'w', 31, 0), 'w', { x: true, y: true });
    expect(west.x).toBe(230);
    expect(west.x + west.width).toBe(start.x + start.width);
  });

  it('keeps the opposite corner fixed when the aspect ratio is locked', () => {
    const nw = resizeRect({ x: 100, y: 100, width: 200, height: 100 }, 'nw', 40, 0, { keepRatio: true });
    expect(nw).toEqual({ x: 140, y: 120, width: 160, height: 80 });
  });

  it('applies the ratio to side handles as well', () => {
    const r = { x: 0, y: 0, width: 200, height: 100 };
    expect(resizeRect(r, 'e', 100, 0, { keepRatio: true })).toMatchObject({ width: 300, height: 150 });
    expect(resizeRect(r, 's', 0, 50, { keepRatio: true })).toMatchObject({ width: 300, height: 150 });
  });
});

describe('resizeRotatedRect', () => {
  const rect = { x: 100, y: 100, width: 200, height: 100 };
  /** Page position of a point given relative to the centre in half-sizes. */
  const cornerAt = (r: Rect, deg: number, hx: number, hy: number) => {
    const rad = (deg * Math.PI) / 180;
    const px = (hx * r.width) / 2;
    const py = (hy * r.height) / 2;
    return [
      r.x + r.width / 2 + px * Math.cos(rad) - py * Math.sin(rad),
      r.y + r.height / 2 + px * Math.sin(rad) + py * Math.cos(rad),
    ];
  };

  it('grows along the rotated axis', () => {
    const r = resizeRotatedRect(rect, 90, 'e', 0, 40);
    expect(r.width).toBeCloseTo(240);
    expect(r.height).toBeCloseTo(100);
  });

  it('keeps the opposite corner fixed and the dragged one under the pointer', () => {
    const r = resizeRotatedRect(rect, 30, 'se', 25, 35);
    const before = cornerAt(rect, 30, -1, -1);
    const after = cornerAt(r, 30, -1, -1);
    expect(after[0]).toBeCloseTo(before[0]);
    expect(after[1]).toBeCloseTo(before[1]);
    const dragged = cornerAt(r, 30, 1, 1);
    const origin = cornerAt(rect, 30, 1, 1);
    expect(dragged[0] - origin[0]).toBeCloseTo(25);
    expect(dragged[1] - origin[1]).toBeCloseTo(35);
  });
});
