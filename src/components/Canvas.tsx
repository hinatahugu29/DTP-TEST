import React, { useCallback, useRef, useEffect, useLayoutEffect, useState } from 'react';
import { DTPElement, Page, PageDimensions, PRESETS, PagePreset } from '../types';
import { ElementContent } from './ElementContent';
import { getRenderElementsForPage } from '../utils/masterPages';
import { resizeRect, resizeRotatedRect, rotationFromPointer, snapResizedEdges } from '../utils/geometry';
import { Move, RotateCcw, Lock } from 'lucide-react';

interface CanvasProps {
  preset: PagePreset;
  isLandscape: boolean;
  pages: Page[];
  elements: DTPElement[];
  selectedElementIds: string[];
  setSelectedElementIds: (ids: string[]) => void;
  activePageId: string;
  setActivePageId: (id: string) => void;
  zoom: number;
  setZoom: React.Dispatch<React.SetStateAction<number>>;
  snapToGrid: boolean;
  onUpdateElement: (id: string, updates: Partial<DTPElement>) => void;
  onUpdateElements: (changes: { id: string; updates: Partial<DTPElement> }[]) => void;
  showMarginGuides?: boolean;
  marginSize?: number;
  showGridBackground?: boolean;
}

export const Canvas: React.FC<CanvasProps> = ({
  preset,
  isLandscape,
  pages,
  elements,
  selectedElementIds,
  setSelectedElementIds,
  activePageId,
  setActivePageId: onActivePageChange,
  zoom,
  setZoom,
  snapToGrid,
  onUpdateElement,
  onUpdateElements,
  showMarginGuides = true,
  marginSize = 15,
  showGridBackground = false,
}) => {
  const canvasViewportRef = useRef<HTMLDivElement>(null);
  const pageAreaRef = useRef<HTMLDivElement>(null);

  // Remembers the page this component itself activated (by click or scroll), so
  // the effect further down can tell those apart from changes made elsewhere
  // (page list, "add page", undo) — only the latter should scroll the canvas.
  const activatedHereRef = useRef<string | null>(null);
  const setActivePageId = useCallback(
    (id: string) => {
      activatedHereRef.current = id;
      onActivePageChange(id);
    },
    [onActivePageChange],
  );

  // Zoom with Ctrl + Scroll and Pan with Shift + Scroll
  useEffect(() => {
    const viewport = canvasViewportRef.current;
    if (!viewport) return;

    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey) {
        e.preventDefault();
        const delta = -e.deltaY;
        const zoomFactor = 0.05;

        setZoom((prevZoom) => {
          let newZoom = prevZoom + (delta > 0 ? zoomFactor : -zoomFactor);
          // clamp between 20% and 250% (same as Toolbar limits)
          newZoom = Math.max(0.2, Math.min(2.5, newZoom));
          return Math.round(newZoom * 100) / 100;
        });
      } else if (e.shiftKey) {
        e.preventDefault();
        const scrollAmount = e.deltaY || e.deltaX;
        viewport.scrollLeft += scrollAmount;
      }
    };

    viewport.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      viewport.removeEventListener('wheel', handleWheel);
    };
  }, [setZoom]);

  // Canvas panning. Above ~150% zoom the page no longer fits the viewport and
  // scrollbars alone are awkward, so support the two conventional gestures:
  // middle-button drag (always) and Space + left drag. Space is only armed
  // while the user isn't typing, and left-drag panning would otherwise fight
  // the marquee — hence the modifier.
  const [isSpaceHeld, setIsSpaceHeld] = useState(false);
  const panStateRef = useRef<{ x: number; y: number; left: number; top: number } | null>(null);

  useEffect(() => {
    const isTyping = () => {
      const el = document.activeElement;
      return el?.tagName === 'INPUT' || el?.tagName === 'TEXTAREA'
        || el?.getAttribute('contenteditable') === 'true';
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isTyping()) {
        // Stop Space from scrolling the viewport while it acts as a modifier.
        e.preventDefault();
        setIsSpaceHeld(true);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setIsSpaceHeld(false);
    };
    // Releasing Space while the tab is unfocused would otherwise leave the
    // canvas stuck in pan mode.
    const handleBlur = () => setIsSpaceHeld(false);

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  useEffect(() => {
    const viewport = canvasViewportRef.current;
    if (!viewport) return;

    const handleMouseDown = (e: MouseEvent) => {
      const isPanGesture = e.button === 1 || (e.button === 0 && isSpaceHeld);
      if (!isPanGesture) return;

      e.preventDefault();
      panStateRef.current = {
        x: e.clientX,
        y: e.clientY,
        left: viewport.scrollLeft,
        top: viewport.scrollTop,
      };
    };

    const handleMouseMove = (e: MouseEvent) => {
      const pan = panStateRef.current;
      if (!pan) return;
      viewport.scrollLeft = pan.left - (e.clientX - pan.x);
      viewport.scrollTop = pan.top - (e.clientY - pan.y);
    };

    const handleMouseUp = () => {
      panStateRef.current = null;
    };

    // Middle-click on a page would otherwise open a new tab / autoscroll.
    const handleAuxClick = (e: MouseEvent) => {
      if (e.button === 1) e.preventDefault();
    };

    viewport.addEventListener('mousedown', handleMouseDown);
    viewport.addEventListener('auxclick', handleAuxClick);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      viewport.removeEventListener('mousedown', handleMouseDown);
      viewport.removeEventListener('auxclick', handleAuxClick);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isSpaceHeld]);

  // Keep activePageId in sync with whichever page is actually most visible
  // while the user scrolls, not just whichever page was last clicked. Without
  // this, scrolling down to look at page 3 but adding an element (still
  // targeting the last-clicked page, e.g. page 1) silently puts new content
  // on a page the user isn't looking at — which reads as "my page's content
  // disappeared" when they later scroll back to what they thought was blank.
  const pageVisibilityRef = useRef<Map<string, number>>(new Map());
  const activePageIdRef = useRef(activePageId);
  activePageIdRef.current = activePageId;
  const pageIdsKey = pages.map((p) => p.id).join('|');
  useEffect(() => {
    const viewport = canvasViewportRef.current;
    if (!viewport) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const pageId = (entry.target as HTMLElement).dataset.pageId;
          if (pageId) pageVisibilityRef.current.set(pageId, entry.intersectionRatio);
        });

        // Start from the active page so that a tie (several pages fully
        // visible when zoomed out) never steals activation from it.
        let bestId = activePageIdRef.current;
        let bestRatio = pageVisibilityRef.current.get(bestId) ?? 0;
        pageVisibilityRef.current.forEach((ratio, id) => {
          if (ratio > bestRatio) {
            bestRatio = ratio;
            bestId = id;
          }
        });
        if (bestId !== activePageIdRef.current) setActivePageId(bestId);
      },
      { root: viewport, threshold: [0, 0.1, 0.25, 0.5, 0.75, 1] },
    );

    const pageEls = viewport.querySelectorAll('[data-page-id]');
    pageEls.forEach((el) => observer.observe(el));

    return () => {
      observer.disconnect();
      pageVisibilityRef.current.clear();
    };
  }, [pageIdsKey, setActivePageId]);

  // A page activated outside the canvas must be brought into view. Otherwise
  // the observer above would hand activation straight back to whichever page is
  // still on screen, and a newly added page could never receive elements.
  const isFirstRenderRef = useRef(true);
  useEffect(() => {
    const activatedHere = activatedHereRef.current === activePageId;
    activatedHereRef.current = null;
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }
    if (activatedHere) return;

    const viewport = canvasViewportRef.current;
    const pageEl = viewport?.querySelector<HTMLElement>(`[data-page-id="${activePageId}"]`);
    if (!viewport || !pageEl) return;
    const top = pageEl.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
    // 84px = ruler (20) + page area padding (64): the first page lands at 0.
    viewport.scrollTop += top - 84;
    // pageIdsKey: follow the active page when pages are reordered or removed.
  }, [activePageId, pageIdsKey]);

  const [dragState, setDragState] = useState<{
    type: 'move' | 'resize' | 'rotate' | null;
    elementId: string | null;
    startX: number;
    startY: number;
    startLeft: number;
    startTop: number;
    startWidth: number;
    startHeight: number;
    startRotation: number;
    resizeHandle: string | null;
    startPositions?: { id: string; x: number; y: number }[];
  }>({
    type: null,
    elementId: null,
    startX: 0,
    startY: 0,
    startLeft: 0,
    startTop: 0,
    startWidth: 0,
    startHeight: 0,
    startRotation: 0,
    resizeHandle: null,
    startPositions: [],
  });

  // Rubber-band (marquee) range selection started on a page's empty background.
  // Coordinates are page-local and unscaled (zoom is divided out on capture) so
  // they can be compared directly against element x/y/width/height.
  const [marquee, setMarquee] = useState<{
    pageId: string;
    startX: number;
    startY: number;
    curX: number;
    curY: number;
    additive: boolean;
    baseIds: string[];
  } | null>(null);

  const marqueeRef = useRef(marquee);
  marqueeRef.current = marquee;

  const [guideLines, setGuideLines] = useState<{
    x?: number;
    y?: number;
    type: 'element' | 'page' | 'margin';
  }[]>([]);

  const activeDim = PRESETS[preset];
  const pageW = isLandscape ? activeDim.height : activeDim.width;
  const pageH = isLandscape ? activeDim.width : activeDim.height;
  const mmW = isLandscape ? activeDim.mmHeight : activeDim.mmWidth;
  const mmH = isLandscape ? activeDim.mmWidth : activeDim.mmHeight;

  const mmToPx = pageW / mmW;

  // Where the active page's top-left corner sits along each ruler, so that the
  // rulers' 0 is the page origin. Uses layout offsets rather than bounding
  // rects, which would be off while the zoom transition is still running.
  const [rulerOrigin, setRulerOrigin] = useState({ x: 0, y: 0 });
  useLayoutEffect(() => {
    const area = pageAreaRef.current;
    const pageEl = area?.querySelector<HTMLElement>(`[data-page-id="${activePageId}"]`);
    if (!area || !pageEl) return;

    const measure = () => {
      // The page scales around its top centre; 20px is the vertical ruler.
      const x = pageEl.offsetLeft + (pageW * (1 - zoom)) / 2 - 20;
      const y = pageEl.offsetTop;
      setRulerOrigin((prev) => (prev.x === x && prev.y === y ? prev : { x, y }));
    };
    measure();
    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(area);
    return () => resizeObserver.disconnect();
  }, [activePageId, pageIdsKey, zoom, pageW, pageH]);

  // Handle click on canvas background to deselect
  const handleCanvasClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains('dtp-page-outer')) {
      setSelectedElementIds([]);
    }
  };

  // Begin a marquee only when the press landed on the page's own background
  // (not on an element, handle or guide overlay), so it never competes with
  // element move/resize drags.
  const handlePageMouseDown = (e: React.MouseEvent, pageId: string) => {
    // Space + left drag is reserved for panning; don't also rubber-band.
    if (e.button !== 0 || isSpaceHeld || e.target !== e.currentTarget) return;

    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    // Scale comes from the rendered rect, not the `zoom` prop: the page has a
    // 300ms transform transition, so mid-animation the two disagree and a
    // marquee started right after a zoom step would land off-target.
    const scale = rect.width / pageW || zoom;
    const x = (e.clientX - rect.left) / scale;
    const y = (e.clientY - rect.top) / scale;

    setActivePageId(pageId);
    setMarquee({
      pageId,
      startX: x,
      startY: y,
      curX: x,
      curY: y,
      additive: e.shiftKey,
      baseIds: e.shiftKey ? [...selectedElementIds] : [],
    });
  };

  // Marquee lifecycle. Selection is only committed on mouseup so a plain click
  // on empty page space (a zero-size band) simply clears the selection.
  // Depends on marquee.pageId rather than the whole marquee object: the band's
  // cur/x cur/y change on every mousemove, and re-subscribing the window
  // listeners that often would be pure churn.
  const marqueePageId = marquee?.pageId;
  useEffect(() => {
    if (!marqueePageId) return;

    const pageEl = document.querySelector<HTMLElement>(`[data-page-id="${marqueePageId}"]`);

    const handleMouseMove = (e: MouseEvent) => {
      if (!pageEl) return;
      const rect = pageEl.getBoundingClientRect();
      const scale = rect.width / pageW || zoom;
      setMarquee(prev => prev && {
        ...prev,
        curX: (e.clientX - rect.left) / scale,
        curY: (e.clientY - rect.top) / scale,
      });
    };

    // Reads the band from marqueeRef rather than from a setMarquee updater:
    // React may run updaters during render, and committing the selection
    // (a parent setState) from inside one trips the "cannot update a component
    // while rendering a different component" warning.
    const handleMouseUp = () => {
      const prev = marqueeRef.current;
      setMarquee(null);
      if (prev) {
        const left = Math.min(prev.startX, prev.curX);
        const right = Math.max(prev.startX, prev.curX);
        const top = Math.min(prev.startY, prev.curY);
        const bottom = Math.max(prev.startY, prev.curY);

        // Anything the band touches counts (intersection, not containment) —
        // matching how DTP tools behave and avoiding the frustration of having
        // to enclose a full-bleed element to catch it.
        const hitIds = elements
          .filter(el =>
            el.pageId === prev.pageId &&
            el.visible !== false &&
            !el.locked &&
            el.x < right && el.x + el.width > left &&
            el.y < bottom && el.y + el.height > top,
          )
          .map(el => el.id);

        // Grabbing one member of a group grabs the whole group, consistent
        // with click-selection in handleDragStart.
        const groupIds = new Set(
          elements.filter(el => hitIds.includes(el.id) && el.groupId).map(el => el.groupId),
        );
        const expanded = new Set(hitIds);
        if (groupIds.size > 0) {
          elements.forEach(el => {
            if (el.groupId && groupIds.has(el.groupId) && el.pageId === prev.pageId) expanded.add(el.id);
          });
        }

        setSelectedElementIds(
          prev.additive ? Array.from(new Set([...prev.baseIds, ...expanded])) : Array.from(expanded),
        );
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [marqueePageId, zoom, pageW, elements, setSelectedElementIds]);

  // Keyboard shortcut handlers (Nudging / Deselect)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Escape always clears the selection. Page background is mostly covered
      // by element boxes (a text frame's empty padding still belongs to the
      // frame), so clicking "nothing" often isn't actually possible — this is
      // the reliable way out without hunting for a gap or leaving the page.
      const typing = document.activeElement?.tagName === 'INPUT'
        || document.activeElement?.tagName === 'TEXTAREA'
        || document.activeElement?.getAttribute('contenteditable') === 'true';

      if (e.key === 'Escape' && !typing) {
        if (marqueeRef.current) setMarquee(null);
        if (selectedElementIds.length > 0) setSelectedElementIds([]);
        return;
      }

      if (selectedElementIds.length === 0) return;

      const selectedElements = elements.filter(el => selectedElementIds.includes(el.id) && !el.locked);
      if (selectedElements.length === 0) return;

      // Avoid nudging while user is typing in inputs or textareas
      if (typing) {
        return;
      }

      const step = e.shiftKey ? 10 : 1;
      let dx = 0;
      let dy = 0;

      if (e.key === 'ArrowUp') dy = -step;
      else if (e.key === 'ArrowDown') dy = step;
      else if (e.key === 'ArrowLeft') dx = -step;
      else if (e.key === 'ArrowRight') dx = step;
      else return; // Ignore other keys

      e.preventDefault();
      selectedElements.forEach(element => {
        onUpdateElement(element.id, {
          x: element.x + dx,
          y: element.y + dy,
        });
      });
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedElementIds, elements, onUpdateElement, setSelectedElementIds]);

  // Global mousemove/mouseup to handle dragging outside element boundaries
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!dragState.type || !dragState.elementId) return;

      const element = elements.find(el => el.id === dragState.elementId);
      if (!element || (element.locked && dragState.type !== 'rotate')) return;

      // Mouse displacement scaled back by the zoom level
      const dx = (e.clientX - dragState.startX) / zoom;
      const dy = (e.clientY - dragState.startY) / zoom;

      if (dragState.type === 'move') {
        const isMulti = dragState.startPositions && dragState.startPositions.length > 0;

        // Shift constrains movement to whichever axis the pointer has travelled
        // furthest along, matching how Shift already means "constrain" for
        // resize (aspect ratio) and rotate (15° steps). The axis is re-evaluated
        // every move, so the user can switch axes mid-drag without releasing.
        const axisLock: 'x' | 'y' | null = e.shiftKey
          ? (Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y')
          : null;

        let targetX = dragState.startLeft + (axisLock === 'y' ? 0 : dx);
        let targetY = dragState.startTop + (axisLock === 'x' ? 0 : dy);

        // Snapping Targets: other elements on the same page
        const snapTargets = elements.filter(el => 
          el.pageId === element.pageId && 
          el.visible && 
          !el.locked && 
          (isMulti ? !dragState.startPositions?.some(pos => pos.id === el.id) : el.id !== element.id)
        );

        let snappedX: number | null = null;
        let snappedY: number | null = null;
        const newGuideLines: typeof guideLines = [];

        const threshold = 6; // snap threshold in px
        const myW = element.width;
        const myH = element.height;

        // 1. Horizontal snap (X-axis)
        const myXCoords = [
          { val: targetX, type: 'left' },
          { val: targetX + myW / 2, type: 'hcenter' },
          { val: targetX + myW, type: 'right' }
        ];

        const marginPx = marginSize * mmToPx;
        const pageXTargets = [
          { val: 0, label: 'page-left' },
          { val: pageW / 2, label: 'page-center' },
          { val: pageW, label: 'page-right' },
          { val: marginPx, label: 'margin-left' },
          { val: pageW - marginPx, label: 'margin-right' }
        ];

        // Check page X snaps
        for (const myX of myXCoords) {
          for (const t of pageXTargets) {
            if (Math.abs(myX.val - t.val) < threshold) {
              if (myX.type === 'left') targetX = t.val;
              else if (myX.type === 'hcenter') targetX = t.val - myW / 2;
              else if (myX.type === 'right') targetX = t.val - myW;
              snappedX = t.val;
              newGuideLines.push({ x: t.val, type: 'page' });
              break;
            }
          }
          if (snappedX !== null) break;
        }

        // Check element X snaps if not snapped to page
        if (snappedX === null) {
          for (const myX of myXCoords) {
            for (const targetEl of snapTargets) {
              const targetXCoords = [
                targetEl.x,
                targetEl.x + targetEl.width / 2,
                targetEl.x + targetEl.width
              ];
              for (const tx of targetXCoords) {
                if (Math.abs(myX.val - tx) < threshold) {
                  if (myX.type === 'left') targetX = tx;
                  else if (myX.type === 'hcenter') targetX = tx - myW / 2;
                  else if (myX.type === 'right') targetX = tx - myW;
                  snappedX = tx;
                  newGuideLines.push({ x: tx, type: 'element' });
                  break;
                }
              }
              if (snappedX !== null) break;
            }
            if (snappedX !== null) break;
          }
        }

        // 2. Vertical snap (Y-axis)
        const myYCoords = [
          { val: targetY, type: 'top' },
          { val: targetY + myH / 2, type: 'vcenter' },
          { val: targetY + myH, type: 'bottom' }
        ];

        const pageYTargets = [
          { val: 0, label: 'page-top' },
          { val: pageH / 2, label: 'page-center' },
          { val: pageH, label: 'page-bottom' },
          { val: marginPx, label: 'margin-top' },
          { val: pageH - marginPx, label: 'margin-bottom' }
        ];

        // Check page Y snaps
        for (const myY of myYCoords) {
          for (const t of pageYTargets) {
            if (Math.abs(myY.val - t.val) < threshold) {
              if (myY.type === 'top') targetY = t.val;
              else if (myY.type === 'vcenter') targetY = t.val - myH / 2;
              else if (myY.type === 'bottom') targetY = t.val - myH;
              snappedY = t.val;
              newGuideLines.push({ y: t.val, type: 'page' });
              break;
            }
          }
          if (snappedY !== null) break;
        }

        // Check element Y snaps
        if (snappedY === null) {
          for (const myY of myYCoords) {
            for (const targetEl of snapTargets) {
              const targetYCoords = [
                targetEl.y,
                targetEl.y + targetEl.height / 2,
                targetEl.y + targetEl.height
              ];
              for (const ty of targetYCoords) {
                if (Math.abs(myY.val - ty) < threshold) {
                  if (myY.type === 'top') targetY = ty;
                  else if (myY.type === 'vcenter') targetY = ty - myH / 2;
                  else if (myY.type === 'bottom') targetY = ty - myH;
                  snappedY = ty;
                  newGuideLines.push({ y: ty, type: 'element' });
                  break;
                }
              }
              if (snappedY !== null) break;
            }
            if (snappedY !== null) break;
          }
        }

        // Re-assert the lock after snapping: an alignment target on the frozen
        // axis could otherwise pull the element up to `threshold` px off it,
        // which reads as the constraint silently leaking.
        if (axisLock === 'x') {
          targetY = dragState.startTop;
          snappedY = null;
        } else if (axisLock === 'y') {
          targetX = dragState.startLeft;
          snappedX = null;
        }

        setGuideLines(
          axisLock === 'x' ? newGuideLines.filter(l => l.y === undefined)
          : axisLock === 'y' ? newGuideLines.filter(l => l.x === undefined)
          : newGuideLines,
        );

        const finalDx = targetX - dragState.startLeft;
        const finalDy = targetY - dragState.startTop;

        // Grid rounding must skip the frozen axis too — an element whose
        // start position isn't already on the 10px grid would otherwise jump
        // sideways on the very axis the user asked to hold still.
        const gridX = snapToGrid && snappedX === null && axisLock !== 'y';
        const gridY = snapToGrid && snappedY === null && axisLock !== 'x';

        if (isMulti) {
          // One batched update: per-element calls each rebuilt the next state
          // from the same stale snapshot, so only the last element moved.
          onUpdateElements(
            (dragState.startPositions ?? []).map(pos => {
              let newX = pos.x + finalDx;
              let newY = pos.y + finalDy;

              if (gridX) newX = Math.round(newX / 10) * 10;
              if (gridY) newY = Math.round(newY / 10) * 10;

              return { id: pos.id, updates: { x: newX, y: newY } };
            }),
          );
        } else {
          let newX = targetX;
          let newY = targetY;

          if (gridX) newX = Math.round(newX / 10) * 10;
          if (gridY) newY = Math.round(newY / 10) * 10;

          onUpdateElement(dragState.elementId, { x: newX, y: newY });
        }
      } 
      else if (dragState.type === 'resize' && dragState.resizeHandle) {
        const handle = dragState.resizeHandle;
        const ratioLocked = element.aspectRatioLocked || e.shiftKey;

        // A rotated element's edges aren't parallel to the page, so grid and
        // edge snapping have nothing meaningful to align to.
        if (dragState.startRotation % 360 !== 0) {
          onUpdateElement(
            dragState.elementId,
            resizeRotatedRect(
              {
                x: dragState.startLeft,
                y: dragState.startTop,
                width: dragState.startWidth,
                height: dragState.startHeight,
              },
              dragState.startRotation,
              handle,
              dx,
              dy,
              { keepRatio: ratioLocked },
            ),
          );
          return;
        }

        let { x: newX, y: newY, width: newWidth, height: newHeight } = resizeRect(
          {
            x: dragState.startLeft,
            y: dragState.startTop,
            width: dragState.startWidth,
            height: dragState.startHeight,
          },
          handle,
          dx,
          dy,
          { keepRatio: ratioLocked, gridSize: snapToGrid ? 10 : undefined },
        );

        // Edge snapping while resizing: the edge being dragged sticks to the
        // page/margin lines and to the edges and centers of the other elements
        // on the page — the same targets the move drag already snaps to.
        // Skipped when the aspect ratio is locked, where snapping one edge
        // would fight the ratio that recomputes the other.
        const resizeGuides: typeof guideLines = [];
        // Track which dimension snapped so the grid rounding below doesn't
        // immediately pull the edge back off its target.
        let snappedEdgeX = false;
        let snappedEdgeY = false;

        if (!ratioLocked) {
          const threshold = 6; // px, matching the move-drag snap threshold
          const marginPx = marginSize * mmToPx;
          const others = elements.filter(
            el => el.pageId === element.pageId && el.visible && el.id !== element.id
          );

          const xTargets: { val: number; type: 'page' | 'element' }[] = [
            { val: 0, type: 'page' },
            { val: pageW / 2, type: 'page' },
            { val: pageW, type: 'page' },
            { val: marginPx, type: 'page' },
            { val: pageW - marginPx, type: 'page' },
            ...others.flatMap(o => ([
              { val: o.x, type: 'element' as const },
              { val: o.x + o.width / 2, type: 'element' as const },
              { val: o.x + o.width, type: 'element' as const },
            ])),
          ];
          const yTargets: { val: number; type: 'page' | 'element' }[] = [
            { val: 0, type: 'page' },
            { val: pageH / 2, type: 'page' },
            { val: pageH, type: 'page' },
            { val: marginPx, type: 'page' },
            { val: pageH - marginPx, type: 'page' },
            ...others.flatMap(o => ([
              { val: o.y, type: 'element' as const },
              { val: o.y + o.height / 2, type: 'element' as const },
              { val: o.y + o.height, type: 'element' as const },
            ])),
          ];

          const nearest = (edge: number, targets: { val: number; type: 'page' | 'element' }[]) =>
            targets.reduce<{ val: number; type: 'page' | 'element' } | null>(
              (best, t) =>
                Math.abs(edge - t.val) < threshold &&
                (best === null || Math.abs(edge - t.val) < Math.abs(edge - best.val))
                  ? t
                  : best,
              null,
            );

          if (handle.includes('e')) {
            const hit = nearest(newX + newWidth, xTargets);
            if (hit) {
              newWidth = Math.max(10, hit.val - newX);
              snappedEdgeX = true;
              resizeGuides.push({ x: hit.val, type: hit.type });
            }
          } else if (handle.includes('w')) {
            // The right edge is pinned while dragging the west handle.
            const right = dragState.startLeft + dragState.startWidth;
            const hit = nearest(newX, xTargets);
            if (hit) {
              newX = Math.min(right - 10, hit.val);
              newWidth = right - newX;
              snappedEdgeX = true;
              resizeGuides.push({ x: hit.val, type: hit.type });
            }
          }

          if (handle.includes('s')) {
            const hit = nearest(newY + newHeight, yTargets);
            if (hit) {
              newHeight = Math.max(10, hit.val - newY);
              snappedEdgeY = true;
              resizeGuides.push({ y: hit.val, type: hit.type });
            }
          } else if (handle.includes('n')) {
            const bottom = dragState.startTop + dragState.startHeight;
            const hit = nearest(newY, yTargets);
            if (hit) {
              newY = Math.min(bottom - 10, hit.val);
              newHeight = bottom - newY;
              snappedEdgeY = true;
              resizeGuides.push({ y: hit.val, type: hit.type });
            }
          }
        }

        setGuideLines(resizeGuides);

        if (snapToGrid && !ratioLocked) {
          ({ x: newX, y: newY, width: newWidth, height: newHeight } = snapResizedEdges(
            { x: newX, y: newY, width: newWidth, height: newHeight },
            handle,
            { x: !snappedEdgeX, y: !snappedEdgeY },
          ));
        }

        onUpdateElement(dragState.elementId, {
          x: newX,
          y: newY,
          width: newWidth,
          height: newHeight,
        });
      } 
      else if (dragState.type === 'rotate') {
        // Calculate center of element
        const pageEl = document.getElementById(`element-${dragState.elementId}`);
        if (!pageEl) return;
        const rect = pageEl.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;

        // Shift snaps to 15 degree steps
        const angleDeg = rotationFromPointer(
          e.clientX - centerX,
          e.clientY - centerY,
          e.shiftKey ? 15 : 1,
        );

        onUpdateElement(dragState.elementId, { rotation: angleDeg });
      }
    };

    const handleMouseUp = () => {
      if (dragState.type) {
        setDragState({
          type: null,
          elementId: null,
          startX: 0,
          startY: 0,
          startLeft: 0,
          startTop: 0,
          startWidth: 0,
          startHeight: 0,
          startRotation: 0,
          resizeHandle: null,
          startPositions: [],
        });
        setGuideLines([]);
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [dragState, zoom, snapToGrid, elements, onUpdateElement, onUpdateElements, marginSize, mmToPx, pageW, pageH]);

  const handleDragStart = (e: React.MouseEvent, elId: string, dragType: 'move' | 'resize' | 'rotate', handle: string | null = null) => {
    // While panning, dragging over an element must not grab it.
    if (isSpaceHeld) return;

    e.stopPropagation();
    e.preventDefault();
    // preventDefault also suppresses the browser's own focus change, so without
    // this the Inspector field stays focused and swallows Delete / arrow keys.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();

    const element = elements.find(el => el.id === elId);
    if (!element) return;

    // Locked means "can't be moved", not "can't be touched". Bailing out
    // entirely used to leave a locked element unselectable from the canvas,
    // so the only way to unlock it was hunting for its row in the layer
    // panel. Select it (so the Inspector can unlock it) but start no drag.
    if (element.locked && dragType !== 'rotate') {
      setActivePageId(element.pageId);
      setSelectedElementIds([elId]);
      return;
    }

    // History is snapshotted by onUpdateElement itself (burst-grouped), so
    // the whole drag/resize/rotate gesture becomes a single undo step without
    // needing a separate commit call here.

    // Set page as active when clicked
    setActivePageId(element.pageId);

    let newSelectedIds = [...selectedElementIds];
    if (dragType === 'move') {
      if (e.shiftKey) {
        // Toggle selection with Shift
        if (newSelectedIds.includes(elId)) {
          newSelectedIds = newSelectedIds.filter(id => id !== elId);
        } else {
          newSelectedIds.push(elId);
        }
      } else {
        // Normal click. If the element belongs to a group, select the whole
        // group so it moves together; otherwise select just this element.
        if (!newSelectedIds.includes(elId) || newSelectedIds.length === 1) {
          newSelectedIds = element.groupId
            ? elements.filter(el => el.groupId === element.groupId && el.pageId === element.pageId).map(el => el.id)
            : [elId];
        }
      }
    } else {
      // Resize/Rotate single select
      newSelectedIds = [elId];
    }
    setSelectedElementIds(newSelectedIds);

    const dragTargets = elements.filter(el => newSelectedIds.includes(el.id) && !el.locked);

    setDragState({
      type: dragType,
      elementId: elId,
      startX: e.clientX,
      startY: e.clientY,
      startLeft: element.x,
      startTop: element.y,
      startWidth: element.width,
      startHeight: element.height,
      startRotation: element.rotation,
      resizeHandle: handle,
      startPositions: dragTargets.map(target => ({ id: target.id, x: target.x, y: target.y }))
    });
  };

  // Create millimeter grid marks for the rulers
  const renderRulerTicks = (axis: 'x' | 'y') => {
    const size = axis === 'x' ? mmW : mmH;
    const ticks = [];
    
    // Create ticks at 5mm intervals
    for (let i = 0; i <= size; i += 5) {
      const pos = rulerOrigin[axis] + i * mmToPx * zoom;
      const isCm = i % 10 === 0;
      
      ticks.push(
        <div 
          key={i} 
          className="absolute flex items-end font-mono text-[8px] text-slate-500"
          style={{
            left: axis === 'x' ? `${pos}px` : 'auto',
            top: axis === 'y' ? `${pos}px` : 'auto',
            width: axis === 'x' ? '1px' : '100%',
            height: axis === 'y' ? '1px' : '100%',
            borderLeft: axis === 'x' ? '1px solid #475569' : 'none',
            borderTop: axis === 'y' ? '1px solid #475569' : 'none',
            paddingLeft: axis === 'x' && isCm ? '3px' : '0',
            paddingTop: axis === 'y' && isCm ? '3px' : '0',
          }}
        >
          {isCm && (
            <span style={{ 
              transform: axis === 'y' ? 'rotate(-90deg)' : 'none', 
              display: 'block',
              marginLeft: axis === 'y' ? '-4px' : '0',
              marginTop: axis === 'y' ? '-10px' : '0',
            }}>
              {i / 10}
            </span>
          )}
        </div>
      );
    }
    return ticks;
  };

  return (
    <div 
      className={`flex-1 overflow-auto bg-slate-950 flex flex-col relative select-none ${
        isSpaceHeld ? 'cursor-grab [&_*]:cursor-grab' : ''
      }`}
      id="dtp-canvas-viewport"
      ref={canvasViewportRef}
      onClick={handleCanvasClick}
    >
      {/* Visual Workspace Rulers */}
      <div className="flex sticky top-0 left-0 z-20 bg-slate-900 border-b border-slate-800 text-slate-500 text-[9px] font-mono h-5 dtp-no-print">
        {/* Intersection block */}
        <div className="w-5 h-5 bg-slate-950 border-r border-slate-800 shrink-0 select-none flex items-center justify-center text-[8px] text-slate-600 font-bold">mm</div>
        {/* X Ruler */}
        <div className="flex-1 relative h-full overflow-hidden" style={{ minWidth: `calc(${pageW * zoom}px + 8rem)` }}>
          <div className="absolute inset-0 bg-slate-900/40">
            {renderRulerTicks('x')}
          </div>
        </div>
      </div>

      <div className="flex flex-1 relative" style={{ minHeight: 'calc(100% - 20px)' }}>
        {/* Y Ruler */}
        <div className="w-5 bg-slate-900 border-r border-slate-800 shrink-0 sticky left-0 z-10 overflow-hidden dtp-no-print">
          <div className="absolute inset-0 bg-slate-900/40">
            {renderRulerTicks('y')}
          </div>
        </div>

        {/* Scrollable Canvas Box */}
        <div 
          ref={pageAreaRef}
          className="flex-1 p-16 flex flex-col items-center gap-12 overflow-visible dtp-page-outer"
          style={{
            minWidth: `calc(${pageW * zoom}px + 8rem)`,
          }}
        >
          {/* Normal pages always render before master pages here, regardless
              of their order in the `pages` array (master pages are appended
              to that array wherever handleAddMasterPage happens to leave
              them). Without this, adding a normal page after a master page
              existed would visually insert it after the master page in this
              scroll list — looking like content got lost or a new page
              wasn't added at the end. */}
          {[...pages.filter(p => !p.isMaster), ...pages.filter(p => p.isMaster)].map((page, pIdx, orderedPages) => {
            const isPageActive = activePageId === page.id;
            const isFirstMaster = page.isMaster && orderedPages[pIdx - 1] && !orderedPages[pIdx - 1].isMaster;

            return (
              <React.Fragment key={page.id}>
              {isFirstMaster && (
                <div className="w-full flex items-center gap-2 text-[10px] text-slate-500 font-mono uppercase tracking-wider dtp-no-print" style={{ width: `${pageW * zoom}px` }}>
                  <div className="flex-1 border-t border-dashed border-slate-700" />
                  <span>マスターページ (Master Pages)</span>
                  <div className="flex-1 border-t border-dashed border-slate-700" />
                </div>
              )}
              <div
                data-page-id={page.id}
                onMouseDown={(e) => handlePageMouseDown(e, page.id)}
                onClick={(e) => {
                  e.stopPropagation();
                  setActivePageId(page.id);
                }}
                // dtp-editor-page (not dtp-printable-page): this is the
                // on-screen editable page block. It must NOT share a class
                // with the hidden #dtp-print-container's page divs, which
                // handleExportPDFDirectly/handleExportAsPNG locate via
                // `document.querySelectorAll('.dtp-printable-page')` — a
                // shared class made that query match both, double-counting
                // pages and potentially rasterizing the on-screen editor
                // view instead of the clean print copy.
                //
                // overflow-hidden: PDF/PNG export already clips each page at
                // its own bounds (App.tsx print container sets
                // `overflow: hidden`), but without it here too, an element
                // taller than the page bleeds visually into the page(s)
                // below it in this scroll view — looking like it belongs to
                // the next page, then "disappearing" once that page becomes
                // active and shows its own (actually empty) content instead.
                className={`dtp-editor-page relative bg-white shadow-2xl transition-all duration-300 transform shrink-0 select-none overflow-hidden ${
                  isPageActive 
                    ? 'ring-2 ring-indigo-500 shadow-indigo-950/20 z-10' 
                    : 'ring-1 ring-slate-800 hover:ring-slate-700'
                }`}
                style={{
                  width: `${pageW}px`,
                  height: `${pageH}px`,
                  backgroundColor: page.backgroundColor,
                  transform: `scale(${zoom})`,
                  transformOrigin: 'top center',
                  marginBottom: `${(pageH * (zoom - 1))}px`, // Correct offset for scaling overflow
                }}
              >
                {/* Thin margin guideline indicator (DTP grid help) - Customizable margin */}
                {showMarginGuides && (
                  <div 
                    className="absolute border border-dashed border-rose-400/30 pointer-events-none rounded dtp-no-print"
                    style={{
                      left: `${marginSize * mmToPx}px`,
                      top: `${marginSize * mmToPx}px`,
                      right: `${marginSize * mmToPx}px`,
                      bottom: `${marginSize * mmToPx}px`,
                    }}
                    title={`推奨プリントマージン (${marginSize}mm)`}
                  />
                )}

                {/* Snap Grid background dots */}
                {showGridBackground && (
                  <div className="absolute inset-0 dtp-dot-bg pointer-events-none dtp-no-print" />
                )}

                {/* Smart Guide Lines */}
                {isPageActive && guideLines.map((line, idx) => (
                  <div 
                    key={idx}
                    className="absolute pointer-events-none z-50 dtp-no-print"
                    style={{
                      left: line.x !== undefined ? `${line.x}px` : '0',
                      top: line.y !== undefined ? `${line.y}px` : '0',
                      width: line.x !== undefined ? '1px' : '100%',
                      height: line.y !== undefined ? '1px' : '100%',
                      borderLeft: line.x !== undefined ? '1px dashed #f43f5e' : 'none',
                      borderTop: line.y !== undefined ? '1px dashed #f43f5e' : 'none',
                    }}
                  />
                ))}

                {/* Rubber-band selection rectangle */}
                {marquee && marquee.pageId === page.id && (
                  <div
                    className="absolute z-[60] pointer-events-none border border-indigo-400 bg-indigo-400/10 dtp-no-print"
                    style={{
                      left: `${Math.min(marquee.startX, marquee.curX)}px`,
                      top: `${Math.min(marquee.startY, marquee.curY)}px`,
                      width: `${Math.abs(marquee.curX - marquee.startX)}px`,
                      height: `${Math.abs(marquee.curY - marquee.startY)}px`,
                    }}
                  />
                )}

                 {/* Elements loop on this page */}
                {(() => {
                  const pageElements = getRenderElementsForPage(page, pages, elements);
                  const normalPages = pages.filter(p => !p.isMaster);
                  const pageIndex = normalPages.findIndex(p => p.id === page.id) + 1;
                  const totalPages = normalPages.length;

                  return pageElements.map((el) => {
                    const isMasterElement = el.id.startsWith('master-bg-');
                    const isSelected = !isMasterElement && selectedElementIds.includes(el.id);
                    const isElementLocked = el.locked || isMasterElement;

                    return (
                      <div
                        id={`element-${el.id}`}
                        key={el.id}
                        onMouseDown={isMasterElement ? undefined : (e) => handleDragStart(e, el.id, 'move')}
                        className={`absolute flex select-none group transition-shadow ${
                          isSelected 
                            ? 'ring-2 ring-indigo-500 z-50' 
                            : isMasterElement ? 'z-10 opacity-70' : 'hover:ring-1 hover:ring-indigo-400/60 z-20'
                        } ${isElementLocked ? 'cursor-default' : 'cursor-move'}`}
                        style={{
                          left: `${el.x}px`,
                          top: `${el.y}px`,
                          width: `${el.width}px`,
                          height: `${el.height}px`,
                          transform: `rotate(${el.rotation}deg)`,
                          opacity: el.opacity,
                        }}
                      >
                        {/* Selected overlay tools */}
                        {isSelected && !isElementLocked && (
                          <div className="absolute -top-7 left-1/2 -translate-x-1/2 bg-indigo-600 text-white rounded px-2 py-0.5 text-[10px] font-bold flex items-center gap-1.5 shadow-md shadow-indigo-950/30 select-none z-[100] dtp-no-print">
                            <Move size={10} />
                            <span>X:{Math.round(el.x)} Y:{Math.round(el.y)}</span>
                            {el.rotation > 0 && <span className="font-mono text-[9px] text-indigo-200">({el.rotation}°)</span>}
                          </div>
                        )}

                        {isSelected && isElementLocked && (
                          <div className="absolute -top-7 left-1/2 -translate-x-1/2 bg-slate-700 text-white rounded px-2 py-0.5 text-[10px] font-bold flex items-center gap-1 shadow-md select-none z-[100] dtp-no-print">
                            <Lock size={10} className="text-amber-400" />
                            <span>ロック中 (Locked)</span>
                          </div>
                        )}

                        {/* Rendering element contents (shared with print/export) */}
                        <ElementContent
                          element={el}
                          pageIndex={pageIndex}
                          totalPages={totalPages}
                          pageName={page.name}
                          allElements={elements}
                        />

                        {/* Interactive Drag/Resize/Rotate handles wrapper (only visible when selected and unlocked) */}
                        {isSelected && !isElementLocked && selectedElementIds.length === 1 && (
                          <div className="absolute inset-0 pointer-events-none z-[60] border-2 border-indigo-500 dtp-no-print">
                            {/* Rotate Handle */}
                            <div 
                              className="absolute -top-6 left-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-indigo-600 hover:bg-indigo-500 flex items-center justify-center cursor-alias pointer-events-auto shadow shadow-indigo-900/50"
                              onMouseDown={(e) => handleDragStart(e, el.id, 'rotate')}
                              title="ドラッグして回転します (Shiftで15度スナップ)"
                            >
                              <RotateCcw size={8} className="text-white" />
                            </div>

                            {/* Corner handles (NW, NE, SE, SW) */}
                            <div 
                              className="absolute -top-1.5 -left-1.5 w-3 h-3 bg-white border-2 border-indigo-500 rounded-full cursor-nwse-resize pointer-events-auto"
                              onMouseDown={(e) => handleDragStart(e, el.id, 'resize', 'nw')}
                            />
                            <div 
                              className="absolute -top-1.5 -right-1.5 w-3 h-3 bg-white border-2 border-indigo-500 rounded-full cursor-nesw-resize pointer-events-auto"
                              onMouseDown={(e) => handleDragStart(e, el.id, 'resize', 'ne')}
                            />
                            <div 
                              className="absolute -bottom-1.5 -right-1.5 w-3 h-3 bg-white border-2 border-indigo-500 rounded-full cursor-nwse-resize pointer-events-auto"
                              onMouseDown={(e) => handleDragStart(e, el.id, 'resize', 'se')}
                            />
                            <div 
                              className="absolute -bottom-1.5 -left-1.5 w-3 h-3 bg-white border-2 border-indigo-500 rounded-full cursor-nesw-resize pointer-events-auto"
                              onMouseDown={(e) => handleDragStart(e, el.id, 'resize', 'sw')}
                            />

                            {/* Edge handles (N, E, S, W) for custom stretching */}
                            <div 
                              className="absolute top-1/2 -translate-y-1/2 -left-1.5 w-1.5 h-3 bg-white border-2 border-indigo-500 rounded-full cursor-ew-resize pointer-events-auto"
                              onMouseDown={(e) => handleDragStart(e, el.id, 'resize', 'w')}
                            />
                            <div 
                              className="absolute top-1/2 -translate-y-1/2 -right-1.5 w-1.5 h-3 bg-white border-2 border-indigo-500 rounded-full cursor-ew-resize pointer-events-auto"
                              onMouseDown={(e) => handleDragStart(e, el.id, 'resize', 'e')}
                            />
                            <div 
                              className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-3 h-1.5 bg-white border-2 border-indigo-500 rounded-full cursor-ns-resize pointer-events-auto"
                              onMouseDown={(e) => handleDragStart(e, el.id, 'resize', 'n')}
                            />
                            <div 
                              className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-1.5 bg-white border-2 border-indigo-500 rounded-full cursor-ns-resize pointer-events-auto"
                              onMouseDown={(e) => handleDragStart(e, el.id, 'resize', 's')}
                            />
                          </div>
                        )}
                      </div>
                    );
                  });
                })()}

                {/* Page Number Indicator */}
                <div className="absolute bottom-3 right-4 text-[9px] text-slate-400 font-mono font-bold select-none dtp-no-print">
                  {page.name} ({activeDim.name}: {mmW}x{mmH}mm)
                </div>
              </div>
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
};
