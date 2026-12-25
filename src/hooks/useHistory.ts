import { useCallback, useState } from 'react';
import { DTPElement, Page, PagePreset } from '../types';

interface HistorySnapshot {
  preset: PagePreset;
  isLandscape: boolean;
  pages: Page[];
  elements: DTPElement[];
}

interface UseHistoryArgs {
  pages: Page[];
  elements: DTPElement[];
  preset: PagePreset;
  isLandscape: boolean;
  activePageId: string;
  setPreset: (v: PagePreset) => void;
  setIsLandscape: (v: boolean) => void;
  setPages: (v: Page[]) => void;
  setElements: (v: DTPElement[]) => void;
  setActivePageId: (v: string) => void;
  setSelectedElementIds: (v: string[]) => void;
}

/**
 * Undo/redo stack for the document (pages/elements/preset/orientation).
 *
 * `undo`/`redo` restore state via the setters passed in `args`, so they must
 * NOT be implemented as `setPast`/`setFuture` updater callbacks — React
 * (StrictMode in particular) may invoke a state updater function more than
 * once to check for impurity, and doing so here would double-apply the
 * restore. Instead they read `past`/`future` directly and are recreated
 * whenever the document itself changes, same as the plain-useState version
 * this replaced.
 */
export function useHistory(args: UseHistoryArgs) {
  const [past, setPast] = useState<HistorySnapshot[]>([]);
  const [future, setFuture] = useState<HistorySnapshot[]>([]);

  const pushToHistory = useCallback(
    (currentPages: Page[], currentElements: DTPElement[], currentPreset: PagePreset, currentLandscape: boolean) => {
      const snapshot: HistorySnapshot = {
        preset: currentPreset,
        isLandscape: currentLandscape,
        pages: JSON.parse(JSON.stringify(currentPages)),
        elements: JSON.parse(JSON.stringify(currentElements)),
      };
      setPast((prev) => [...prev.slice(-49), snapshot]); // limit history to 50 steps
      setFuture([]); // clear future history on new actions
    },
    [],
  );

  const {
    pages, elements, preset, isLandscape, activePageId,
    setPreset, setIsLandscape, setPages, setElements, setActivePageId, setSelectedElementIds,
  } = args;

  const undo = useCallback(() => {
    if (past.length === 0) return;

    const previous = past[past.length - 1];
    const newPast = past.slice(0, past.length - 1);
    const currentSnapshot: HistorySnapshot = {
      preset,
      isLandscape,
      pages: JSON.parse(JSON.stringify(pages)),
      elements: JSON.parse(JSON.stringify(elements)),
    };

    setPast(newPast);
    setFuture((prev) => [currentSnapshot, ...prev]);

    setPreset(previous.preset);
    setIsLandscape(previous.isLandscape);
    setPages(previous.pages);
    setElements(previous.elements);
    if (previous.pages.length > 0 && !previous.pages.some((p) => p.id === activePageId)) {
      setActivePageId(previous.pages[0].id);
    }
    setSelectedElementIds([]);
  }, [past, pages, elements, preset, isLandscape, activePageId, setPreset, setIsLandscape, setPages, setElements, setActivePageId, setSelectedElementIds]);

  const redo = useCallback(() => {
    if (future.length === 0) return;

    const next = future[0];
    const newFuture = future.slice(1);
    const currentSnapshot: HistorySnapshot = {
      preset,
      isLandscape,
      pages: JSON.parse(JSON.stringify(pages)),
      elements: JSON.parse(JSON.stringify(elements)),
    };

    setPast((prev) => [...prev, currentSnapshot]);
    setFuture(newFuture);

    setPreset(next.preset);
    setIsLandscape(next.isLandscape);
    setPages(next.pages);
    setElements(next.elements);
    if (next.pages.length > 0 && !next.pages.some((p) => p.id === activePageId)) {
      setActivePageId(next.pages[0].id);
    }
    setSelectedElementIds([]);
  }, [future, pages, elements, preset, isLandscape, activePageId, setPreset, setIsLandscape, setPages, setElements, setActivePageId, setSelectedElementIds]);

  return { pushToHistory, undo, redo, canUndo: past.length > 0, canRedo: future.length > 0 };
}
