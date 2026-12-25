import { RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { easeZoom } from '../utils/zoom';

/** Time constant of the easing; a step has all but settled after four of these. */
const EASE_MS = 50;

/** A spot on a page, and where on the screen it has to stay. */
interface Anchor {
  page: HTMLElement;
  pageX: number;
  pageY: number;
  clientX: number;
  clientY: number;
}

/**
 * Eases the zoom level that is drawn towards the requested one, keeping one
 * spot in place on the screen.
 *
 * The level is animated here rather than with a CSS transition because the page
 * size, the space around it, the rulers and the scroll position all have to
 * change in the same frame. When only the page eased, it jumped sideways on
 * every wheel notch and drifted back.
 */
export const useSmoothZoom = (
  target: number,
  setTarget: (zoom: number) => void,
  viewportRef: RefObject<HTMLElement | null>,
) => {
  const [zoom, setZoom] = useState(target);
  const zoomRef = useRef(target);
  const anchorRef = useRef<Anchor | null>(null);
  const targetRef = useRef(target);
  targetRef.current = target;

  /** Keep what is at this screen position there during the next zoom. */
  const holdAt = useCallback(
    (clientX: number, clientY: number) => {
      const held = anchorRef.current;
      // Measuring again on every notch would let rounding errors add up.
      if (held && held.clientX === clientX && held.clientY === clientY) return;

      const distance = (rect: DOMRect) => Math.max(rect.top - clientY, clientY - rect.bottom, 0);
      let nearest: { page: HTMLElement; rect: DOMRect } | null = null;
      viewportRef.current?.querySelectorAll<HTMLElement>('[data-page-id]').forEach((page) => {
        const rect = page.getBoundingClientRect();
        if (!nearest || distance(rect) < distance(nearest.rect)) nearest = { page, rect };
      });
      const found = nearest as { page: HTMLElement; rect: DOMRect } | null;
      anchorRef.current = found && {
        page: found.page,
        pageX: (clientX - found.rect.left) / zoomRef.current,
        pageY: (clientY - found.rect.top) / zoomRef.current,
        clientX,
        clientY,
      };
    },
    [viewportRef],
  );

  /** Change the requested level around a screen position. */
  const zoomAt = useCallback(
    (clientX: number, clientY: number, change: (zoom: number) => number) => {
      const next = change(targetRef.current);
      // At the limit there is no zoom to hold the spot for.
      if (next === targetRef.current) return;
      holdAt(clientX, clientY);
      targetRef.current = next;
      setTarget(next);
    },
    [holdAt, setTarget],
  );

  useEffect(() => {
    if (zoomRef.current === target) {
      anchorRef.current = null;
      return;
    }
    // Zoomed from the toolbar: hold the middle of the view.
    const view = viewportRef.current?.getBoundingClientRect();
    if (view && !anchorRef.current) holdAt(view.left + view.width / 2, view.top + view.height / 2);

    const easeMs = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : EASE_MS;
    let last: number | null = null;
    let frame = 0;
    const step = (now: number) => {
      // After a slow frame, carry on smoothly instead of leaping ahead.
      const elapsed = last === null ? 16 : Math.min(now - last, 40);
      last = now;
      zoomRef.current = easeZoom(zoomRef.current, target, elapsed, easeMs);
      if (zoomRef.current !== target) frame = requestAnimationFrame(step);
      // Drawn within this frame, together with the scrolling below.
      flushSync(() => setZoom(zoomRef.current));
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, viewportRef, holdAt]);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const anchor = anchorRef.current;
    if (!viewport || !anchor?.page.isConnected) return;
    const rect = anchor.page.getBoundingClientRect();
    viewport.scrollLeft += rect.left + anchor.pageX * zoom - anchor.clientX;
    viewport.scrollTop += rect.top + anchor.pageY * zoom - anchor.clientY;
    if (zoom === target) anchorRef.current = null;
    // Only a change of the drawn level moves the page.
  }, [zoom]);

  /** Stop where the zoom is now, so that a press lands on what is under it. */
  const settle = useCallback(() => {
    if (zoomRef.current !== target) setTarget(zoomRef.current);
  }, [target, setTarget]);

  return { zoom, zoomAt, settle };
};
