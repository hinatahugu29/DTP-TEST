/**
 * True while the focused control uses arrow keys and Space itself: text fields,
 * editable text and drop-down lists. A list keeps focus after a choice is made
 * with the mouse, so without SELECT here ↓ would move the selected element
 * instead of picking the next option.
 */
export const focusOwnsArrowKeys = (el: Element | null = document.activeElement): boolean =>
  !!el &&
  (el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    (el as HTMLElement).isContentEditable);
