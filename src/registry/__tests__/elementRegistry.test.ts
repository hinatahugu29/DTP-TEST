import { describe, expect, it } from 'vitest';
import { createDefaultElement, ELEMENT_REGISTRY } from '../elementRegistry';
import { ElementType } from '../../types';

describe('elementRegistry', () => {
  const allTypes: ElementType[] = ['text', 'markdown', 'latex', 'typst', 'html', 'image', 'shape', 'mermaid'];

  it('defines metadata for every ElementType', () => {
    for (const type of allTypes) {
      const meta = ELEMENT_REGISTRY[type];
      expect(meta).toBeDefined();
      expect(meta.type).toBe(type);
      expect(meta.defaultWidth).toBeGreaterThan(0);
      expect(meta.defaultHeight).toBeGreaterThan(0);
    }
  });

  it('creates centered, grid-snapped elements with type-specific defaults', () => {
    const htmlEl = createDefaultElement({
      type: 'html',
      pageId: 'page-1',
      pageWidth: 794,
      pageHeight: 1123,
      snapToGrid: true,
    });
    expect(htmlEl.fontSize).toBe(16);
    expect(htmlEl.x % 10).toBe(0);
    expect(htmlEl.y % 10).toBe(0);

    const shapeEl = createDefaultElement({
      type: 'shape',
      pageId: 'page-1',
      pageWidth: 800,
      pageHeight: 1000,
      snapToGrid: false,
      shapeType: 'circle',
    });
    expect(shapeEl.shapeType).toBe('circle');
    expect(shapeEl.fillColor).toBe('#4f46e5');
    expect(shapeEl.padding).toBe(0);

    const imgEl = createDefaultElement({
      type: 'image',
      pageId: 'page-1',
      pageWidth: 800,
      pageHeight: 1000,
      snapToGrid: false,
    });
    expect(imgEl.aspectRatioLocked).toBe(true);
    expect(imgEl.imageFilters?.brightness).toBe(100);
  });
});
