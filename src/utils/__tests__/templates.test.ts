import { describe, expect, it } from 'vitest';
import { getPageDimensions } from '../geometry';
import { TEMPLATES } from '../templates';

describe('templates', () => {
  it.each(TEMPLATES.map((t) => [t.name, t] as const))('%s fits its page', (_name, t) => {
    const { width, height } = getPageDimensions(t.preset, t.isLandscape);
    const elements = t.elements(t.pages[0].id);
    for (const el of elements) {
      // Decoration may bleed off the edge, but its centre belongs on the page.
      expect(el.x + el.width / 2, el.id).toBeLessThanOrEqual(width);
      expect(el.y + el.height / 2, el.id).toBeLessThanOrEqual(height);
    }
    const texts = elements.filter((el) => el.type === 'text');
    for (const el of texts) expect(el.x + el.width, el.id).toBeLessThanOrEqual(width);
  });
});
