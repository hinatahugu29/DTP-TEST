import type React from 'react';

/** Bits of `MouseEvent.buttons`, which use other numbers than `button`. */
export const LEFT_HELD = 1;
export const MIDDLE_HELD = 4;

/** Pointer travel, in screen pixels, below which a press is still a click. */
export const DRAG_THRESHOLD = 3;

/**
 * For content being edited: following a link in it would replace the whole app
 * with the linked page.
 */
export const ignoreLinks = (e: React.MouseEvent) => {
  if ((e.target as Element).closest('a')) e.preventDefault();
};
