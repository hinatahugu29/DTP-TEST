import { useCallback, useEffect, useRef } from 'react';
import { DTPElement, Page, PagePreset } from '../types';
import { TEMPLATES } from '../utils/templates';
import { loadProject, migrateLegacyLocalStorage, saveProject } from '../utils/projectStorage';

interface UseProjectStorageArgs {
  setProjectName: (v: string) => void;
  setPreset: (v: PagePreset) => void;
  setIsLandscape: (v: boolean) => void;
  setPages: (v: Page[]) => void;
  setElements: (v: DTPElement[]) => void;
  setActivePageId: (v: string) => void;
  setShowMarginGuides: (v: boolean) => void;
  setMarginSize: (v: number) => void;
  setShowGridBackground: (v: boolean) => void;
  setColorSwatches: (v: string[]) => void;
  showMarginGuides: boolean;
  marginSize: number;
  showGridBackground: boolean;
  colorSwatches: string[];
}

/**
 * Loads the saved project on mount (migrating any pre-IndexedDB localStorage
 * autosave once) and exposes a stable `save` function for autosaving.
 * Reads the latest args via a ref so `save`'s identity never changes as the
 * document changes, which keeps every callback that depends on it stable too.
 */
export function useProjectStorage(args: UseProjectStorageArgs) {
  const saveErrorWarnedRef = useRef(false);
  const argsRef = useRef(args);
  argsRef.current = args;

  useEffect(() => {
    (async () => {
      const a = argsRef.current;
      // Migrate any project autosaved under the old localStorage scheme
      // before this IndexedDB-backed store existed, then fall back to
      // whatever is already in IndexedDB.
      const migrated = await migrateLegacyLocalStorage();
      const saved = migrated ?? (await loadProject());

      if (saved) {
        try {
          const parsed = saved as Record<string, any>;
          a.setProjectName(parsed.projectName || '山田太郎の学術CV');
          a.setPreset(parsed.preset || 'A4');
          a.setIsLandscape(parsed.isLandscape ?? false);
          a.setPages(parsed.pages || []);
          a.setElements(parsed.elements || []);
          if (parsed.pages?.length > 0) {
            a.setActivePageId(parsed.pages[0].id);
          }
          if (parsed.showMarginGuides !== undefined) a.setShowMarginGuides(parsed.showMarginGuides);
          if (parsed.marginSize !== undefined) a.setMarginSize(parsed.marginSize);
          if (parsed.showGridBackground !== undefined) a.setShowGridBackground(parsed.showGridBackground);
          if (parsed.colorSwatches !== undefined) a.setColorSwatches(parsed.colorSwatches);
        } catch (e) {
          console.error('Error restoring saved project:', e);
        }
      } else {
        // Load '学術用 CV / レジュメ' as default design
        const cvTemplate = TEMPLATES.find((t) => t.name.includes('CV'));
        if (cvTemplate) {
          a.setProjectName(cvTemplate.name);
          a.setPreset(cvTemplate.preset);
          a.setIsLandscape(cvTemplate.isLandscape);
          a.setPages(cvTemplate.pages);
          a.setElements(cvTemplate.elements(cvTemplate.pages[0].id));
          a.setActivePageId(cvTemplate.pages[0].id);
        }
      }
    })();
  }, []);

  const save = useCallback(
    (
      currentName: string,
      currentPreset: PagePreset,
      currentLandscape: boolean,
      currentPages: Page[],
      currentElements: DTPElement[],
      currentShowMargin?: boolean,
      currentMarginSize?: number,
      currentShowGrid?: boolean,
      currentSwatches?: string[],
    ) => {
      const a = argsRef.current;
      const data = {
        projectName: currentName,
        preset: currentPreset,
        isLandscape: currentLandscape,
        pages: currentPages,
        elements: currentElements,
        showMarginGuides: currentShowMargin !== undefined ? currentShowMargin : a.showMarginGuides,
        marginSize: currentMarginSize !== undefined ? currentMarginSize : a.marginSize,
        showGridBackground: currentShowGrid !== undefined ? currentShowGrid : a.showGridBackground,
        colorSwatches: currentSwatches !== undefined ? currentSwatches : a.colorSwatches,
        updatedAt: new Date().toISOString(),
      };
      saveProject(data).catch((err) => {
        // Warn once per session so autosave failures aren't silent, and
        // don't spam on every subsequent change.
        if (!saveErrorWarnedRef.current) {
          saveErrorWarnedRef.current = true;
          console.error('Failed to save project to IndexedDB:', err);
          alert(
            '自動保存に失敗しました（プライベートブラウジングモード等が原因の可能性があります）。\n' +
              '「JSONエクスポート (.dtp)」でファイルとして保存することをおすすめします。',
          );
        }
      });
    },
    [],
  );

  return { save };
}
