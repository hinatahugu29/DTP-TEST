import { describe, expect, it } from 'vitest';
import {
  computeDistributionChanges,
  computePageAlignmentChanges,
  computeSelectionAlignmentChanges,
  getPageDimensions,
  getSelectionBounds,
  rectsIntersect,
  snapValue,
} from '../geometry';
import { DTPElement } from '../../types';

const makeEl = (id: string, x: number, y: number, width = 100, height = 50, locked = false): DTPElement => ({
  id,
  type: 'text',
  x,
  y,
  width,
  height,
  rotation: 0,
  opacity: 1,
  locked,
  visible: true,
  pageId: 'page-1',
});

describe('geometry utilities', () => {
  it('computes portrait and landscape page dimensions', () => {
    expect(getPageDimensions('A4', false)).toEqual({
      width: 794,
      height: 1123,
      mmWidth: 210,
      mmHeight: 297,
    });
    expect(getPageDimensions('A4', true)).toEqual({
      width: 1123,
      height: 794,
      mmWidth: 297,
      mmHeight: 210,
    });
  });

  it('snaps values to grid', () => {
    expect(snapValue(14, 10)).toBe(10);
    expect(snapValue(16, 10)).toBe(20);
  });

  it('detects rectangle intersection', () => {
    expect(rectsIntersect({ x: 0, y: 0, width: 10, height: 10 }, { x: 5, y: 5, width: 10, height: 10 })).toBe(true);
    expect(rectsIntersect({ x: 0, y: 0, width: 10, height: 10 }, { x: 10, y: 0, width: 10, height: 10 })).toBe(false);
  });

  it('computes selection bounds', () => {
    const bounds = getSelectionBounds([makeEl('a', 10, 20, 100, 40), makeEl('b', 80, 10, 50, 100)]);
    expect(bounds).toEqual({ x: 10, y: 10, width: 120, height: 100 });
    expect(getSelectionBounds([])).toBeNull();
  });

  it('aligns unlocked elements to page center and skips locked elements', () => {
    const els = [makeEl('a', 0, 0, 100, 50, false), makeEl('b', 0, 0, 100, 50, true)];
    const changes = computePageAlignmentChanges(els, 'center', 'A4', false, 15);
    expect(changes).toEqual([{ id: 'a', updates: { x: 347 } }]);
  });

  it('aligns elements relative to selection bounding box', () => {
    const els = [makeEl('a', 10, 20, 100, 40), makeEl('b', 110, 80, 60, 40)];
    const changes = computeSelectionAlignmentChanges(els, 'left');
    expect(changes).toEqual([
      { id: 'a', updates: { x: 10 } },
      { id: 'b', updates: { x: 10 } },
    ]);
  });

  it('distributes 3+ elements evenly by center', () => {
    const els = [
      makeEl('a', 0, 0, 20, 20),   // center 10
      makeEl('b', 20, 0, 20, 20),  // center 30 -> should become 60 (x=50)
      makeEl('c', 100, 0, 20, 20), // center 110
    ];
    const changes = computeDistributionChanges(els, 'horizontal');
    expect(changes).toEqual([{ id: 'b', updates: { x: 50 } }]);
  });
});
