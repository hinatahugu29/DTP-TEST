import { describe, expect, it } from 'vitest';
import { easeZoom, MAX_ZOOM, MIN_ZOOM, zoomByWheel } from '../zoom';

describe('zoomByWheel', () => {
  it('changes by the same ratio at every level', () => {
    expect(zoomByWheel(1, -100)).toBeCloseTo(1.11, 5);
    expect(zoomByWheel(2, -100)).toBeCloseTo(2.21, 5);
    expect(zoomByWheel(1, 100)).toBeCloseTo(0.9, 5);
  });

  it('treats a notch reported in lines like one in pixels', () => {
    expect(zoomByWheel(1, -3, 1)).toBe(zoomByWheel(1, -100));
  });

  it('keeps the small steps of a pinch', () => {
    const next = zoomByWheel(1, -0.2);
    expect(next).toBeGreaterThan(1);
    expect(next).toBeLessThan(1.005);
  });

  it('stays within the limits', () => {
    expect(zoomByWheel(MAX_ZOOM, -100)).toBe(MAX_ZOOM);
    expect(zoomByWheel(MIN_ZOOM, 100)).toBe(MIN_ZOOM);
  });
});

describe('easeZoom', () => {
  it('moves steadily towards the target and lands on it', () => {
    let zoom = 1;
    for (let i = 0; i < 60; i++) {
      const next = easeZoom(zoom, 1.5, 16, 50);
      expect(next).toBeGreaterThanOrEqual(zoom);
      expect(next).toBeLessThanOrEqual(1.5);
      zoom = next;
    }
    expect(zoom).toBe(1.5);
  });

  it('jumps when there is no easing', () => {
    expect(easeZoom(1, 0.5, 16, 0)).toBe(0.5);
  });
});
