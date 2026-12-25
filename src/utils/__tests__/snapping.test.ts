import { describe, expect, it } from 'vitest';
import { snapMove } from '../snapping';

const box = (x: number, y: number, width = 50, height = 50) => ({ x, y, width, height });
const page = { pageW: 1000, pageH: 1000, marginPx: 60 };

describe('snapMove', () => {
  it('sticks to the nearest line rather than the first one in range', () => {
    // 4px from the page margin (60) but only 1px from the other element (65)
    const snap = snapMove(box(64, 500), { ...page, others: [box(65, 100)] });
    expect(snap.x).toBe(65);
    expect(snap.guidesX).toContainEqual({ x: 65, type: 'element' });
  });

  it('centres between two neighbours and reports both gaps', () => {
    const others = [box(100, 500), box(300, 500)];
    const snap = snapMove(box(203, 500), { ...page, others });
    expect(snap.x).toBe(200);
    expect(snap.guidesX.filter((g) => g.type === 'gap')).toEqual([
      { y: 525, type: 'gap', from: 150, to: 200 },
      { y: 525, type: 'gap', from: 250, to: 300 },
    ]);
  });

  it('continues an existing spacing on either side', () => {
    const others = [box(200, 500), box(277, 500)]; // gap of 27
    expect(snapMove(box(351, 500), { ...page, others }).x).toBe(354);
    expect(snapMove(box(120, 500), { ...page, others }).x).toBe(123);
  });

  it('ignores elements that are not in the same row', () => {
    const others = [box(200, 100), box(277, 100)];
    expect(snapMove(box(351, 500), { ...page, others }).x).toBeNull();
  });

  it('offers the bleed edge only when bleed is on', () => {
    expect(snapMove(box(-10, 500), { ...page, others: [] }).x).toBeNull();
    expect(snapMove(box(-10, 500), { ...page, others: [], bleedPx: 11 }).x).toBe(-11);
  });
});
