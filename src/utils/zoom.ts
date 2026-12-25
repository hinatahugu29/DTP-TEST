export const MIN_ZOOM = 0.2;
export const MAX_ZOOM = 2.5;

/** Largest change one wheel event may cause: one notch, a ratio of about 1.1. */
const NOTCH = 0.1;

const LINE_HEIGHT = 33;

/**
 * The zoom level after a wheel event. It changes by a ratio, so a notch looks
 * the same size at every level; the small deltas of a trackpad pinch give
 * proportionally small steps.
 */
export const zoomByWheel = (zoom: number, deltaY: number, deltaMode = 0): number => {
  const pixels = deltaMode === 0 ? deltaY : deltaY * LINE_HEIGHT;
  const step = Math.max(-NOTCH, Math.min(NOTCH, -pixels / 100));
  const next = zoom * Math.exp(step);
  // Whole percentages for notches; rounding a pinch would swallow its steps.
  const tidy = Math.abs(step) === NOTCH ? Math.round(next * 100) / 100 : next;
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, tidy));
};

/** One frame of easing from `zoom` towards `target`, landing on it exactly. */
export const easeZoom = (zoom: number, target: number, elapsedMs: number, easeMs: number): number => {
  const rest = Math.log(target / zoom);
  if (Math.abs(rest) < 0.001 || easeMs <= 0) return target;
  return zoom * Math.exp(rest * (1 - Math.exp(-elapsedMs / easeMs)));
};
