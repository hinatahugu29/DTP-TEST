import { describe, expect, it } from 'vitest';
import { createDefaultElement } from '../../registry/elementRegistry';
import { DTPElement } from '../../types';
import { computeWrapFloats } from '../textWrap';

const make = (type: 'text' | 'shape', rect: Partial<DTPElement>): DTPElement =>
  createDefaultElement({
    type,
    pageId: 'p1',
    pageWidth: 794,
    pageHeight: 1123,
    snapToGrid: false,
    overrides: { padding: 0, ...rect },
  });

const text = make('text', { x: 100, y: 100, width: 400, height: 300 });

describe('computeWrapFloats', () => {
  it('outlines an obstacle on the left, leaving the lines above it free', () => {
    const shape = make('shape', { x: 100, y: 150, width: 120, height: 80 });
    expect(computeWrapFloats(text, [text, shape])).toEqual([
      {
        side: 'left',
        width: 120,
        height: 130,
        shape: 'polygon(0px 0px, 0px 0px, 0px 50px, 120px 50px, 120px 130px, 0px 130px)',
      },
    ]);
  });

  it('merges obstacles on the same side into one float', () => {
    const a = make('shape', { x: 400, y: 100, width: 100, height: 50 });
    const b = make('shape', { x: 300, y: 250, width: 200, height: 50 });
    const floats = computeWrapFloats(text, [text, a, b]);
    expect(floats).toHaveLength(1);
    expect(floats[0]).toMatchObject({ side: 'right', width: 200, height: 200 });
  });

  it('measures from inside the padding', () => {
    const shape = make('shape', { x: 100, y: 100, width: 120, height: 80 });
    expect(computeWrapFloats({ ...text, padding: 8 }, [shape])[0]).toMatchObject({ width: 112, height: 72 });
  });

  it('ignores hidden, non-overlapping and other-page elements', () => {
    const rect = { x: 100, y: 100, width: 50, height: 50 };
    expect(
      computeWrapFloats(text, [
        make('shape', { ...rect, visible: false }),
        make('shape', { ...rect, pageId: 'p2' }),
        make('shape', { ...rect, x: 600 }),
        make('text', rect),
      ]),
    ).toEqual([]);
  });

  it('keeps the requested gap on every side', () => {
    const shape = make('shape', { x: 100, y: 150, width: 120, height: 80 });
    expect(computeWrapFloats({ ...text, wrapGap: 10 }, [shape])[0]).toEqual({
      side: 'left',
      width: 130,
      height: 140,
      shape: 'polygon(0px 0px, 0px 0px, 0px 40px, 130px 40px, 130px 140px, 0px 140px)',
    });
  });

  it('follows the outline of a circle', () => {
    const circle = make('shape', { x: 0, y: 150, width: 200, height: 200, shapeType: 'circle' });
    const [float] = computeWrapFloats(text, [circle]);
    expect(float.width).toBeCloseTo(100, 0);
    // Near its top the circle hardly reaches into the text yet.
    const firstReach = Number(float.shape.match(/([\d.]+)px 50px/g)?.at(-1)?.split('px')[0]);
    expect(firstReach).toBeLessThan(40);
  });

  describe('in vertical text', () => {
    const vertical: DTPElement = { ...text, writingMode: 'vertical' };

    it('outlines an obstacle at the top, counting lines from the right', () => {
      const shape = make('shape', { x: 350, y: 100, width: 100, height: 80 });
      expect(computeWrapFloats(vertical, [vertical, shape])).toEqual([
        {
          side: 'left',
          width: 150,
          height: 80,
          shape: 'polygon(150px 0px, 150px 0px, 100px 0px, 100px 80px, 0px 80px, 0px 0px)',
        },
      ]);
    });

    it('puts an obstacle near the bottom at the end of the lines', () => {
      const shape = make('shape', { x: 350, y: 320, width: 100, height: 80 });
      expect(computeWrapFloats({ ...vertical, wrapGap: 10 }, [shape])).toEqual([
        {
          side: 'right',
          width: 160,
          height: 90,
          shape: 'polygon(160px 90px, 160px 90px, 120px 90px, 120px 0px, 0px 0px, 0px 90px)',
        },
      ]);
    });

    it('measures from inside the padding', () => {
      const shape = make('shape', { x: 400, y: 100, width: 100, height: 80 });
      expect(computeWrapFloats({ ...vertical, padding: 8 }, [shape])[0]).toMatchObject({ width: 92, height: 72 });
    });

    it('leaves Markdown, which is always horizontal, alone', () => {
      const shape = make('shape', { x: 100, y: 150, width: 120, height: 80 });
      const markdown: DTPElement = { ...vertical, type: 'markdown' };
      expect(computeWrapFloats(markdown, [shape])).toEqual(computeWrapFloats(text, [shape]));
    });
  });

  it('takes rotation into account', () => {
    const bar = make('shape', { x: 60, y: 190, width: 200, height: 20, rotation: 90 });
    const [float] = computeWrapFloats(text, [bar]);
    expect(float.width).toBeCloseTo(70);
    expect(float.height).toBeCloseTo(200);
  });
});
