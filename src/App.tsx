import React, { useState, useEffect, useCallback, useTransition, useRef } from 'react';
import { Page, DTPElement, PagePreset, PRESETS, ShapeType, ElementType, ImageFilters } from './types';
import { Toolbar } from './components/Toolbar';
import { Sidebar } from './components/Sidebar';
import { Canvas } from './components/Canvas';
import { Inspector } from './components/Inspector';
import { ResizeHandle } from './components/ResizeHandle';
import { TEMPLATES, createInitialProject } from './utils/templates';
import { ElementContent } from './components/ElementContent';
import { getRenderElementsForPage } from './utils/masterPages';
import { jsPDF } from 'jspdf';
// html2canvas-pro: maintained fork that parses modern CSS colors (oklch/lab/
// color()) which Tailwind v4 emits and the original html2canvas cannot handle.
import html2canvas from 'html2canvas-pro';
import { useHistory } from './hooks/useHistory';
import { useProjectStorage } from './hooks/useProjectStorage';
import { UserTemplate, loadUserTemplates, saveUserTemplates } from './utils/projectStorage';
import { save, open } from '@tauri-apps/plugin-dialog';
import { writeTextFile, writeFile } from '@tauri-apps/plugin-fs';
import { join } from '@tauri-apps/api/path';

// Next unused number for an auto-generated page name (e.g. "ページ 3"),
// based on the highest number actually present rather than a plain count —
// so deleting a page in the middle and adding a new one doesn't produce a
// name that collides with one still on screen.
const nextPageNumber = (existingPages: Page[], pattern: RegExp): number => {
  const maxExisting = existingPages.reduce((max, p) => {
    const match = p.name.match(pattern);
    const n = match ? parseInt(match[1], 10) : 0;
    return Number.isFinite(n) ? Math.max(max, n) : max;
  }, 0);
  return maxExisting + 1;
};

export default function App() {
  // 1. Core States
  const [projectName, setProjectName] = useState<string>('山田太郎の学術CV');
  const [preset, setPreset] = useState<PagePreset>('A4');
  const [isLandscape, setIsLandscape] = useState<boolean>(false);
  const [pages, setPages] = useState<Page[]>([
    { id: 'page-1', name: 'ページ 1', backgroundColor: '#ffffff' },
  ]);
  const [elements, setElements] = useState<DTPElement[]>([]);
  const [selectedElementIds, setSelectedElementIds] = useState<string[]>([]);
  const [activePageId, setActivePageId] = useState<string>('page-1');
  const [zoom, setZoom] = useState<number>(0.85);
  const [snapToGrid, setSnapToGrid] = useState<boolean>(true);

  // DTP Assistant States
  const [showMarginGuides, setShowMarginGuides] = useState<boolean>(true);
  const [marginSize, setMarginSize] = useState<number>(15); // in mm
  const [showGridBackground, setShowGridBackground] = useState<boolean>(false);
  const [colorSwatches, setColorSwatches] = useState<string[]>([
    '#000000', '#ffffff', '#1e293b', '#475569', '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'
  ]);

  // 3. UI States
  const [exporting, setExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<string>('');
  const [copiedElements, setCopiedElements] = useState<DTPElement[]>([]);
  const [userTemplates, setUserTemplates] = useState<UserTemplate[]>([]);
  useEffect(() => {
    loadUserTemplates().then(setUserTemplates);
  }, []);
  const [, startTransition] = useTransition();

  // Groups a burst of rapid handleUpdateElement calls (dragging a slider,
  // typing into a text field, or an in-progress Canvas drag/resize/rotate)
  // into a single history entry: a snapshot is pushed only for the first call
  // of a burst, and the burst is considered over after a short pause with no
  // further updates.
  const updateBurstActiveRef = useRef(false);
  const updateBurstTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Resizable side panels (persisted as a UI preference).
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    const v = Number(localStorage.getItem('dtp_sidebar_w'));
    return v >= 220 && v <= 640 ? v : 320;
  });
  const [inspectorWidth, setInspectorWidth] = useState<number>(() => {
    const v = Number(localStorage.getItem('dtp_inspector_w'));
    return v >= 220 && v <= 640 ? v : 320;
  });
  useEffect(() => {
    localStorage.setItem('dtp_sidebar_w', String(sidebarWidth));
  }, [sidebarWidth]);
  useEffect(() => {
    localStorage.setItem('dtp_inspector_w', String(inspectorWidth));
  }, [inspectorWidth]);

  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  // True only while the native print dialog is open. We flip the print deck
  // to real display:block via this state (not just via @media print) so it
  // has genuine, already-computed multi-page layout by the time
  // window.print() runs — see handlePrintToPDF for why.
  const [isPrinting, setIsPrinting] = useState<boolean>(false);

  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => {
        setIsFullscreen(true);
      }).catch((err) => {
        console.error(`Fullscreen error: ${err.message}`);
      });
    } else {
      document.exitFullscreen().then(() => {
        setIsFullscreen(false);
      });
    }
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const { pushToHistory, undo, redo, canUndo, canRedo } = useHistory({
    pages,
    elements,
    preset,
    isLandscape,
    activePageId,
    setPreset,
    setIsLandscape,
    setPages,
    setElements,
    setActivePageId,
    setSelectedElementIds,
  });

  // Loads the saved project on mount (migrating any pre-IndexedDB
  // localStorage autosave once) and autosaves changes back to IndexedDB.
  const { save: handleSaveToLocalStorage } = useProjectStorage({
    setProjectName,
    setPreset,
    setIsLandscape,
    setPages,
    setElements,
    setActivePageId,
    setShowMarginGuides,
    setMarginSize,
    setShowGridBackground,
    setColorSwatches,
    showMarginGuides,
    marginSize,
    showGridBackground,
    colorSwatches,
  });

  // Sync preset changes and dimensions
  const activeDim = PRESETS[preset];
  const pageW = isLandscape ? activeDim.height : activeDim.width;
  const pageH = isLandscape ? activeDim.width : activeDim.height;

  // Zoom-to-fit calculation
  const handleZoomToFit = useCallback(() => {
    const editorArea = document.querySelector('.dtp-page-outer');
    if (!editorArea) return;
    const viewportW = editorArea.clientWidth - 120;
    const zoomW = viewportW / pageW;
    setZoom(Math.max(0.3, Math.min(1.5, Math.round(zoomW * 100) / 100)));
  }, [pageW]);

  // 4. Element Operations
  const handleAddElement = useCallback((type: ElementType, options?: { shapeType?: ShapeType }) => {
    pushToHistory(pages, elements, preset, isLandscape);

    const defaultFilters: ImageFilters = {
      brightness: 100,
      contrast: 100,
      saturate: 100,
      grayscale: 0,
      blur: 0
    };

    // Spawn coordinate around center of current page view
    const elW = type === 'image' || type === 'mermaid' ? 320 : type === 'shape' ? 120 : 250;
    const elH = type === 'image' || type === 'mermaid' ? 240 : type === 'shape' ? 120 : 120;
    const spawnX = Math.round((pageW - elW) / 2);
    const spawnY = Math.round((pageH - elH) / 2);

    const newElement: DTPElement = {
      id: `el-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      type,
      x: snapToGrid ? Math.round(spawnX / 10) * 10 : spawnX,
      y: snapToGrid ? Math.round(spawnY / 10) * 10 : spawnY,
      width: elW,
      height: elH,
      rotation: 0,
      opacity: 1,
      locked: false,
      visible: true,
      pageId: activePageId,

      // Initial specific content values
      text: type === 'latex' ? '\\sum_{n=1}^{\\infty} \\frac{1}{n^2} = \\frac{\\pi^2}{6}' :
            type === 'markdown' ? '### 新しい見出し\n- リスト項目1\n- リスト項目2\n\nダブルクリックして編集...' :
            type === 'html' ? '<div style="background: #e0f2fe; color: #0369a1; padding: 12px; border-radius: 8px; font-weight: bold; text-align: center;">\n  ✨ カスタムHTMLバッジ\n</div>' :
            type === 'text' ? '新しいテキストブロック。インスペクタで書式を自由に変更可能。' : 
            type === 'mermaid' ? 'graph TD\n  A[開始] --> B(処理)\n  B --> C{条件}\n  C -->|Yes| D[結果1]\n  C -->|No| E[結果2]' : undefined,
      
      fontFamily: 'sans-serif',
      // 'html' defaults to 16 (the zoom baseline in ElementContent — 16 means
      // "render pasted HTML at its authored size, unscaled") rather than 13.
      fontSize: type === 'text' ? 15 : type === 'html' ? 16 : 13,
      fontWeight: 'normal',
      textAlign: 'left',
      color: '#1e293b',
      padding: type === 'shape' ? 0 : 8,
      borderRadius: type === 'shape' ? 0 : 4,
      borderWidth: 0,
      borderStyle: 'none',
      borderColor: '#e2e8f0',
      boxShadow: 'none',

      shapeType: options?.shapeType,
      fillColor: type === 'shape' ? '#4f46e5' : undefined,
      imageUrl: type === 'image' ? '' : undefined,
      imageFilters: type === 'image' ? defaultFilters : undefined,
      aspectRatioLocked: type === 'image' ? true : false,
    };

    const newElements = [...elements, newElement];
    setElements(newElements);
    setSelectedElementIds([newElement.id]);
    handleSaveToLocalStorage(projectName, preset, isLandscape, pages, newElements);
  }, [pages, elements, preset, isLandscape, activePageId, pageW, pageH, snapToGrid, projectName, handleSaveToLocalStorage, pushToHistory]);

  // Batch sibling of handleUpdateElement. Callers that touch several elements
  // at once (multi-select drag, align, distribute) used to call
  // handleUpdateElement in a synchronous loop — but each call derives its next
  // state from the same `elements` closure value, so every iteration discarded
  // the previous one and only the last element actually moved. Applying all
  // changes in one pass fixes that, and collapses N localStorage writes into 1.
  const handleUpdateElements = useCallback((changes: { id: string; updates: Partial<DTPElement> }[]) => {
    if (changes.length === 0) return;

    if (!updateBurstActiveRef.current) {
      updateBurstActiveRef.current = true;
      pushToHistory(pages, elements, preset, isLandscape);
    }
    if (updateBurstTimeoutRef.current) clearTimeout(updateBurstTimeoutRef.current);
    updateBurstTimeoutRef.current = setTimeout(() => {
      updateBurstActiveRef.current = false;
      updateBurstTimeoutRef.current = null;
    }, 600);

    const byId = new Map(changes.map(c => [c.id, c.updates]));
    const updated = elements.map((el) => (byId.has(el.id) ? { ...el, ...byId.get(el.id) } : el));
    setElements(updated);
    startTransition(() => {
      handleSaveToLocalStorage(projectName, preset, isLandscape, pages, updated);
    });
  }, [pages, elements, preset, isLandscape, projectName, handleSaveToLocalStorage, pushToHistory]);

  const handleUpdateElement = useCallback((id: string, updates: Partial<DTPElement>) => {
    // First update of a burst (see updateBurstActiveRef above): snapshot the
    // pre-edit state once so the whole burst is a single undo step, instead
    // of either never being undoable or spamming one entry per keystroke/tick.
    if (!updateBurstActiveRef.current) {
      updateBurstActiveRef.current = true;
      pushToHistory(pages, elements, preset, isLandscape);
    }
    if (updateBurstTimeoutRef.current) clearTimeout(updateBurstTimeoutRef.current);
    updateBurstTimeoutRef.current = setTimeout(() => {
      updateBurstActiveRef.current = false;
      updateBurstTimeoutRef.current = null;
    }, 600);

    // Side effects (the lazy save below) must not live inside a setState
    // updater callback — React may invoke an updater more than once (e.g. to
    // check purity), which would double-fire them and can corrupt hook order
    // on the surrounding component. Compute `updated` from the closure value
    // instead, and save after the setter call.
    const updated = elements.map((el) => (el.id === id ? { ...el, ...updates } : el));
    setElements(updated);
    startTransition(() => {
      handleSaveToLocalStorage(projectName, preset, isLandscape, pages, updated);
    });
  }, [pages, elements, preset, isLandscape, projectName, handleSaveToLocalStorage, pushToHistory]);

  const handleDeleteElements = useCallback((ids: string[]) => {
    pushToHistory(pages, elements, preset, isLandscape);
    const updated = elements.filter((el) => !ids.includes(el.id));
    setElements(updated);
    setSelectedElementIds([]);
    handleSaveToLocalStorage(projectName, preset, isLandscape, pages, updated);
  }, [pages, elements, preset, isLandscape, handleSaveToLocalStorage, projectName, pushToHistory]);

  // Adjust layer stacking orders
  const handleReorderElement = useCallback((id: string, direction: 'up' | 'down' | 'top' | 'bottom') => {
    pushToHistory(pages, elements, preset, isLandscape);
    const pageEls = elements.filter(el => el.pageId === activePageId);
    const otherEls = elements.filter(el => el.pageId !== activePageId);

    const idx = pageEls.findIndex(el => el.id === id);
    if (idx === -1) return;

    const item = pageEls[idx];
    const newPageEls = [...pageEls];
    newPageEls.splice(idx, 1); // remove

    if (direction === 'top') {
      newPageEls.push(item);
    } else if (direction === 'bottom') {
      newPageEls.unshift(item);
    } else if (direction === 'up') {
      const newIdx = Math.min(newPageEls.length, idx + 1);
      newPageEls.splice(newIdx, 0, item);
    } else if (direction === 'down') {
      const newIdx = Math.max(0, idx - 1);
      newPageEls.splice(newIdx, 0, item);
    }

    const compiled = [...otherEls, ...newPageEls];
    setElements(compiled);
    handleSaveToLocalStorage(projectName, preset, isLandscape, pages, compiled);
  }, [pages, elements, preset, isLandscape, activePageId, handleSaveToLocalStorage, projectName, pushToHistory]);

  const handleToggleLock = useCallback((id: string) => {
    const updated = elements.map((el) => (el.id === id ? { ...el, locked: !el.locked } : el));
    setElements(updated);
    startTransition(() => {
      handleSaveToLocalStorage(projectName, preset, isLandscape, pages, updated);
    });
  }, [pages, elements, preset, isLandscape, projectName, handleSaveToLocalStorage]);

  const handleToggleVisibility = useCallback((id: string) => {
    const updated = elements.map((el) => (el.id === id ? { ...el, visible: !el.visible } : el));
    setElements(updated);
    startTransition(() => {
      handleSaveToLocalStorage(projectName, preset, isLandscape, pages, updated);
    });
  }, [pages, elements, preset, isLandscape, projectName, handleSaveToLocalStorage]);

  // Group / Ungroup selected elements so they move and select together.
  const handleGroupElements = useCallback(() => {
    if (selectedElementIds.length < 2) return;
    pushToHistory(pages, elements, preset, isLandscape);
    const groupId = `group-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const updated = elements.map((el) =>
      selectedElementIds.includes(el.id) ? { ...el, groupId } : el
    );
    setElements(updated);
    handleSaveToLocalStorage(projectName, preset, isLandscape, pages, updated);
  }, [selectedElementIds, pages, elements, preset, isLandscape, projectName, handleSaveToLocalStorage, pushToHistory]);

  const handleUngroupElements = useCallback(() => {
    const groupIds = new Set(
      elements.filter((el) => selectedElementIds.includes(el.id) && el.groupId).map((el) => el.groupId)
    );
    if (groupIds.size === 0) return;
    pushToHistory(pages, elements, preset, isLandscape);
    const updated = elements.map((el) =>
      el.groupId && groupIds.has(el.groupId) ? { ...el, groupId: undefined } : el
    );
    setElements(updated);
    handleSaveToLocalStorage(projectName, preset, isLandscape, pages, updated);
  }, [selectedElementIds, pages, elements, preset, isLandscape, projectName, handleSaveToLocalStorage, pushToHistory]);

  // 5. Page Operations
  const handleAddPage = useCallback(() => {
    pushToHistory(pages, elements, preset, isLandscape);
    const newPageId = `page-${Date.now()}`;
    // Base the number on the highest existing "ページ N" among normal pages
    // rather than just counting them, so deleting a page in the middle and
    // adding a new one doesn't produce a name that collides with one still
    // on screen.
    const nextNumber = nextPageNumber(pages.filter(p => !p.isMaster), /^ページ (\d+)$/);
    const newPages = [
      ...pages,
      { id: newPageId, name: `ページ ${nextNumber}`, backgroundColor: '#ffffff', isMaster: false },
    ];
    setPages(newPages);
    setActivePageId(newPageId);
    handleSaveToLocalStorage(projectName, preset, isLandscape, newPages, elements);
  }, [pages, elements, preset, isLandscape, handleSaveToLocalStorage, projectName, pushToHistory]);

  const handleAddMasterPage = useCallback(() => {
    pushToHistory(pages, elements, preset, isLandscape);
    const newPageId = `master-${Date.now()}`;
    const nextNumber = nextPageNumber(pages.filter(p => p.isMaster), /^マスターページ (\d+)$/);
    const newPages = [
      ...pages,
      { id: newPageId, name: `マスターページ ${nextNumber}`, backgroundColor: '#ffffff', isMaster: true },
    ];
    setPages(newPages);
    setActivePageId(newPageId);
    handleSaveToLocalStorage(projectName, preset, isLandscape, newPages, elements);
  }, [pages, elements, preset, isLandscape, handleSaveToLocalStorage, projectName, pushToHistory]);

  const handleDeletePage = useCallback((pageId: string) => {
    if (pages.length <= 1) return;
    pushToHistory(pages, elements, preset, isLandscape);
    const newPages = pages.filter((p) => p.id !== pageId);
    const newElements = elements.filter((el) => el.pageId !== pageId);
    
    setPages(newPages);
    setElements(newElements);
    
    if (activePageId === pageId) {
      setActivePageId(newPages[0].id);
    }
    setSelectedElementIds([]);
    handleSaveToLocalStorage(projectName, preset, isLandscape, newPages, newElements);
  }, [pages, elements, preset, isLandscape, activePageId, handleSaveToLocalStorage, projectName, pushToHistory]);

  const handleDuplicatePage = useCallback((pageId: string) => {
    pushToHistory(pages, elements, preset, isLandscape);
    const sourcePage = pages.find((p) => p.id === pageId);
    if (!sourcePage) return;

    const newPageId = `page-cloned-${Date.now()}`;
    const newPage: Page = {
      ...sourcePage,
      id: newPageId,
      name: `${sourcePage.name} (コピー)`,
    };

    // Duplicate all elements. Group IDs are remapped so the cloned page's
    // groups aren't linked to the source page's groups.
    const pageElements = elements.filter((el) => el.pageId === pageId);
    const dupPageGroupIdMap = new Map<string, string>();
    const clonedElements: DTPElement[] = pageElements.map((el) => {
      let newGroupId: string | undefined;
      if (el.groupId) {
        if (!dupPageGroupIdMap.has(el.groupId)) {
          dupPageGroupIdMap.set(el.groupId, `group-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`);
        }
        newGroupId = dupPageGroupIdMap.get(el.groupId);
      }
      return {
        ...el,
        id: `el-cloned-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        pageId: newPageId,
        groupId: newGroupId,
        // No offset: a duplicated page must be pixel-identical to its source.
        // The clones live on a *different* page, so there is nothing to
        // "distinguish" them from — shifting by 20px only broke alignment
        // with master-page items, margins and every other page in the doc.
      };
    });

    const pageIndex = pages.findIndex((p) => p.id === pageId);
    const newPages = [...pages];
    newPages.splice(pageIndex + 1, 0, newPage);

    const updatedElements = [...elements, ...clonedElements];
    setPages(newPages);
    setElements(updatedElements);
    setActivePageId(newPageId);
    handleSaveToLocalStorage(projectName, preset, isLandscape, newPages, updatedElements);
  }, [pages, elements, preset, isLandscape, handleSaveToLocalStorage, projectName, pushToHistory]);

  const handleUpdatePage = useCallback((id: string, updates: Partial<Page>) => {
    const updated = pages.map((p) => (p.id === id ? { ...p, ...updates } : p));
    setPages(updated);
    startTransition(() => {
      handleSaveToLocalStorage(projectName, preset, isLandscape, updated, elements);
    });
  }, [pages, elements, preset, isLandscape, projectName, handleSaveToLocalStorage]);

  // Load preset templates
  const handleLoadTemplate = useCallback((templateName: string) => {
    const template = TEMPLATES.find((t) => t.name === templateName);
    if (!template) return;

    pushToHistory(pages, elements, preset, isLandscape);

    setProjectName(template.name);
    setPreset(template.preset);
    setIsLandscape(template.isLandscape);
    setPages(template.pages);
    
    const initialElements = template.elements(template.pages[0].id);
    setElements(initialElements);
    setActivePageId(template.pages[0].id);
    setSelectedElementIds([]);

    handleSaveToLocalStorage(template.name, template.preset, template.isLandscape, template.pages, initialElements);
  }, [pages, elements, preset, isLandscape, handleSaveToLocalStorage, pushToHistory]);

  // Save the current document as a reusable user template (distinct from
  // the built-in TEMPLATES catalog).
  const handleSaveAsUserTemplate = useCallback((name: string) => {
    const newTemplate: UserTemplate = {
      id: `utpl-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      name,
      createdAt: new Date().toISOString(),
      preset,
      isLandscape,
      pages: JSON.parse(JSON.stringify(pages)),
      elements: JSON.parse(JSON.stringify(elements)),
    };
    setUserTemplates((prev) => {
      const updated = [...prev, newTemplate];
      saveUserTemplates(updated);
      return updated;
    });
  }, [pages, elements, preset, isLandscape]);

  const handleLoadUserTemplate = useCallback((id: string) => {
    const template = userTemplates.find((t) => t.id === id);
    if (!template) return;

    pushToHistory(pages, elements, preset, isLandscape);

    setProjectName(template.name);
    setPreset(template.preset);
    setIsLandscape(template.isLandscape);
    setPages(template.pages);
    setElements(template.elements);
    setActivePageId(template.pages[0]?.id ?? 'page-1');
    setSelectedElementIds([]);

    handleSaveToLocalStorage(template.name, template.preset, template.isLandscape, template.pages, template.elements);
  }, [userTemplates, pages, elements, preset, isLandscape, handleSaveToLocalStorage, pushToHistory]);

  const handleDeleteUserTemplate = useCallback((id: string) => {
    setUserTemplates((prev) => {
      const updated = prev.filter((t) => t.id !== id);
      saveUserTemplates(updated);
      return updated;
    });
  }, []);

  // 6. JSON Export / Import Files
  const handleExportJSON = useCallback(async () => {
    const data = {
      projectName,
      preset,
      isLandscape,
      pages,
      elements,
      version: '1.2.0',
    };
    const defaultName = `${projectName.toLowerCase().replace(/\s+/g, '_')}_project.dtp`;

    // Use Tauri's native Save As dialog instead of an <a download> click: in
    // the desktop webview there's no browser download manager, so <a
    // download> either silently writes to a default folder or does nothing
    // visible — the user has no way to see or choose where the file went.
    try {
      const path = await save({
        defaultPath: defaultName,
        filters: [{ name: 'DTP Project', extensions: ['dtp', 'json'] }],
      });
      if (!path) return; // user cancelled
      await writeTextFile(path, JSON.stringify(data, null, 2));
    } catch (err) {
      console.error('JSON export failed:', err);
      alert(`プロジェクトのエクスポート中にエラーが発生しました。\n${String(err instanceof Error ? err.message : err)}`);
    }
  }, [projectName, preset, isLandscape, pages, elements]);

  const handleImportJSON = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (parsed.pages && parsed.elements) {
          pushToHistory(pages, elements, preset, isLandscape);
          setProjectName(parsed.projectName || 'インポートしたドキュメント');
          setPreset(parsed.preset || 'A4');
          setIsLandscape(parsed.isLandscape ?? false);
          setPages(parsed.pages);
          setElements(parsed.elements);
          if (parsed.pages.length > 0) {
            setActivePageId(parsed.pages[0].id);
          }
          setSelectedElementIds([]);
          alert('プロジェクトのインポートに成功しました！');
        } else {
          alert('無効なファイル形式です。DTP Web Designerのプロジェクトファイルを選択してください。');
        }
      } catch (err) {
        alert('ファイルの読み込み中にエラーが発生しました。');
      }
    };
    reader.readAsText(file);
  }, [pages, elements, preset, isLandscape, pushToHistory]);

  const handleClearProject = useCallback(() => {
    if (confirm('プロジェクト全体を完全に消去しますか？ この操作は取り消せません。')) {
      pushToHistory(pages, elements, preset, isLandscape);
      setProjectName('新規デザイン');
      setPreset('A4');
      setIsLandscape(false);
      const defaultPages = [{ id: 'page-1', name: 'ページ 1', backgroundColor: '#ffffff' }];
      setPages(defaultPages);
      setElements([]);
      setActivePageId('page-1');
      setSelectedElementIds([]);
      handleSaveToLocalStorage('新規デザイン', 'A4', false, defaultPages, []);
    }
  }, [pages, elements, preset, isLandscape, handleSaveToLocalStorage, pushToHistory]);

  // 7. High-Quality PDF / PNG Exports
  const handlePrintToPDF = useCallback(() => {
    // We deselect everything so highlight borders are hidden during rendering
    setSelectedElementIds([]);

    // Flip the print deck to real display:block (via React state) instead of
    // relying solely on the @media print CSS rule to toggle it at print time.
    // In the Tauri desktop build (WebView2), the print pipeline can compute
    // pagination from a layout snapshot taken before the print stylesheet
    // fully applies — if the multi-page deck only becomes visible via the
    // media query, WebView2 sometimes paginates as if just the first page's
    // worth of content exists. Making it genuinely visible in the DOM a beat
    // before calling window.print() gives the print engine a real,
    // already-computed multi-page layout to work from.
    // Chromium / WebView2 take both the PDF's Title metadata and the suggested
    // file name straight from document.title — which is the app's own <title>,
    // so "Save as PDF" would produce a file titled after the software instead
    // of the document. Swap in the project name for the duration of the print.
    // (The direct jsPDF export sets its Title via setProperties instead.)
    const originalTitle = document.title;
    document.title = projectName.trim() || 'Untitled';

    setIsPrinting(true);
    setTimeout(() => {
      window.print();
      // Some WebView2 builds don't reliably fire 'afterprint', so also
      // restore on a timeout as a fallback in addition to the event.
      setIsPrinting(false);
      document.title = originalTitle;
    }, 200);
  }, [projectName]);

  useEffect(() => {
    const handleAfterPrint = () => setIsPrinting(false);
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  // Prepare the print deck (#dtp-print-container, normally display:none) for
  // raster capture: move it on-screen but off-viewport so html2canvas can lay it
  // out and measure real page sizes. Returns a cleanup function that restores it.
  const preparePrintCapture = (): (() => void) => {
    const container = document.getElementById('dtp-print-container') as HTMLElement | null;
    if (!container) return () => {};
    const prevStyle = container.getAttribute('style') || '';
    container.classList.remove('hidden');
    container.style.cssText = 'display:block;position:fixed;left:-100000px;top:0;z-index:-1;pointer-events:none;';
    return () => {
      container.setAttribute('style', prevStyle);
      container.classList.add('hidden');
    };
  };

  // Direct client-side PDF export compiled using html2canvas and jsPDF.
  const handleExportPDFDirectly = async () => {
    setExporting(true);
    setExportProgress('ページを画像化しています...');
    setSelectedElementIds([]);

    const cleanup = preparePrintCapture();
    try {
      const { mmWidth, mmHeight } = PRESETS[preset];
      const pdfW = isLandscape ? mmHeight : mmWidth;
      const pdfH = isLandscape ? mmWidth : mmHeight;

      const pdf = new jsPDF({
        orientation: isLandscape ? 'landscape' : 'portrait',
        unit: 'mm',
        format: [pdfW, pdfH]
      });

      const pageContainers = document.querySelectorAll('.dtp-printable-page');
      const normalPages = pages.filter(p => !p.isMaster);

      for (let i = 0; i < pageContainers.length; i++) {
        setExportProgress(`ページ ${i + 1} / ${pageContainers.length} を処理中...`);
        const el = pageContainers[i] as HTMLElement;

        const canvas = await html2canvas(el, {
          scale: 2.5, // Ultra-high 2.5x density render!
          useCORS: true,
          logging: false,
          backgroundColor: normalPages[i]?.backgroundColor || '#ffffff'
        });

        const imgData = canvas.toDataURL('image/jpeg', 0.95);
        if (i > 0) pdf.addPage();
        pdf.addImage(imgData, 'JPEG', 0, 0, pdfW, pdfH);
      }

      setExportProgress('PDFファイルを保存しています...');
      // pdf.save() uses the same <a download> trick as the old JSON export —
      // unreliable in the desktop webview (no download manager, no visible
      // save location). Get the raw bytes and write them via a native
      // Save As dialog instead.
      const path = await save({
        defaultPath: `${projectName.toLowerCase().replace(/\s+/g, '_')}_export.pdf`,
        filters: [{ name: 'PDF', extensions: ['pdf'] }],
      });
      if (path) {
        // Acrobat などのビューアはタイトルバーに PDF のメタデータ Title を出す。
        // 未設定だと生成ソフト名が出てしまうので、保存ファイル名（拡張子なし）を
        // Title に入れてファイル名と一致させる。
        const fileTitle = (path.split(/[\\/]/).pop() ?? '').replace(/\.pdf$/i, '');
        pdf.setProperties({
          title: fileTitle || projectName,
          subject: projectName,
          creator: 'DTP Web Designer',
        });
        const bytes = pdf.output('arraybuffer') as ArrayBuffer;
        await writeFile(path, new Uint8Array(bytes));
      }
    } catch (e) {
      console.error('Direct PDF export failed:', e);
      alert(`PDFのエクスポート中にエラーが発生しました。\n${String(e instanceof Error ? e.message : e)}`);
    } finally {
      cleanup();
      setExporting(false);
      setExportProgress('');
    }
  };

  const handleExportAsPNG = async () => {
    setExporting(true);
    setExportProgress('画像をレンダリング中...');
    setSelectedElementIds([]);

    const cleanup = preparePrintCapture();
    try {
      const pageContainers = document.querySelectorAll('.dtp-printable-page');
      const normalPages = pages.filter(p => !p.isMaster);

      // Multiple <a download> clicks in a row (one per page) is exactly the
      // pattern that's unreliable in the desktop webview. Ask once where to
      // put the pages (a folder, since there can be several files), then
      // write each page's PNG into it directly.
      const dir = await open({ directory: true, title: 'PNG画像の保存先フォルダを選択' });
      if (!dir) return; // user cancelled

      for (let i = 0; i < pageContainers.length; i++) {
        setExportProgress(`ページ ${i + 1} / ${pageContainers.length} を処理中...`);
        const el = pageContainers[i] as HTMLElement;

        const canvas = await html2canvas(el, {
          scale: 2,
          useCORS: true,
          logging: false,
          backgroundColor: normalPages[i]?.backgroundColor || '#ffffff'
        });

        const blob: Blob = await new Promise((resolve, reject) =>
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png')
        );
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const filename = `${projectName.toLowerCase().replace(/\s+/g, '_')}_page_${i + 1}.png`;
        await writeFile(await join(dir, filename), bytes);
      }
      setExportProgress('保存が完了しました。');
    } catch (e) {
      console.error('PNG export failed:', e);
      alert(`PNG画像のエクスポート中にエラーが発生しました。\n${String(e instanceof Error ? e.message : e)}`);
    } finally {
      cleanup();
      setExporting(false);
      setExportProgress('');
    }
  };

  // Mouse-wheel over a number/range input adjusts its value (instead of
  // scrolling the panel). Handled globally so every numeric field benefits
  // without wiring an onWheel to each one.
  useEffect(() => {
    const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    const onWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement;
      if (!(target instanceof HTMLInputElement)) return;
      if (target.type !== 'number' && target.type !== 'range') return;
      if (target.disabled || target.readOnly) return;

      e.preventDefault();
      const step = parseFloat(target.step) || 1;
      const dir = e.deltaY < 0 ? 1 : -1;
      let next = (parseFloat(target.value) || 0) + dir * step;
      if (target.min !== '') next = Math.max(parseFloat(target.min), next);
      if (target.max !== '') next = Math.min(parseFloat(target.max), next);
      next = parseFloat(next.toFixed(4)); // avoid float noise for fractional steps

      // Set through the native setter, then fire an input event so React's
      // controlled onChange handler runs with the new value.
      valueSetter?.call(target, String(next));
      target.dispatchEvent(new Event('input', { bubbles: true }));
    };
    document.addEventListener('wheel', onWheel, { passive: false });
    return () => document.removeEventListener('wheel', onWheel);
  }, []);

  // Paste an image straight from the OS clipboard (e.g. a screenshot tool's
  // Ctrl+C, or a copied image from another app) as an image element. This is a
  // native ClipboardEvent, separate from the Ctrl+V keydown handler below
  // (which only replays our own internally-copied elements).
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || document.activeElement?.getAttribute('contenteditable') === 'true') {
        return;
      }

      const items = e.clipboardData?.items;
      if (!items) return;
      const imageItem = Array.from(items).find((it) => it.kind === 'file' && it.type.startsWith('image/'));
      if (!imageItem) return;
      const file = imageItem.getAsFile();
      if (!file) return;

      e.preventDefault();
      const reader = new FileReader();
      reader.onload = (ev) => {
        const dataUrl = ev.target?.result;
        if (typeof dataUrl !== 'string') return;

        // If exactly one image element is selected, paste replaces its
        // picture (the natural "paste screenshot into this block" flow).
        const selected = elements.filter((el) => selectedElementIds.includes(el.id));
        if (selected.length === 1 && selected[0].type === 'image' && !selected[0].locked) {
          pushToHistory(pages, elements, preset, isLandscape);
          const updated = elements.map((el) => (el.id === selected[0].id ? { ...el, imageUrl: dataUrl } : el));
          setElements(updated);
          handleSaveToLocalStorage(projectName, preset, isLandscape, pages, updated);
          return;
        }

        // Otherwise, insert a new image element sized to the pasted image's
        // aspect ratio (capped so huge screenshots don't dwarf the page).
        const img = new Image();
        img.onload = () => {
          const maxDim = 420;
          const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
          const elW = Math.max(40, Math.round(img.naturalWidth * scale));
          const elH = Math.max(40, Math.round(img.naturalHeight * scale));
          const spawnX = Math.round((pageW - elW) / 2);
          const spawnY = Math.round((pageH - elH) / 2);

          pushToHistory(pages, elements, preset, isLandscape);
          const newElement: DTPElement = {
            id: `el-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
            type: 'image',
            x: snapToGrid ? Math.round(spawnX / 10) * 10 : spawnX,
            y: snapToGrid ? Math.round(spawnY / 10) * 10 : spawnY,
            width: elW,
            height: elH,
            rotation: 0,
            opacity: 1,
            locked: false,
            visible: true,
            pageId: activePageId,
            padding: 0,
            borderRadius: 4,
            borderWidth: 0,
            borderStyle: 'none',
            borderColor: '#e2e8f0',
            boxShadow: 'none',
            imageUrl: dataUrl,
            imageFilters: { brightness: 100, contrast: 100, saturate: 100, grayscale: 0, blur: 0 },
            aspectRatioLocked: true,
          };
          const newElements = [...elements, newElement];
          setElements(newElements);
          setSelectedElementIds([newElement.id]);
          handleSaveToLocalStorage(projectName, preset, isLandscape, pages, newElements);
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    };

    document.addEventListener('paste', handlePaste);
    return () => document.removeEventListener('paste', handlePaste);
  }, [elements, selectedElementIds, pages, preset, isLandscape, activePageId, pageW, pageH, snapToGrid, projectName, pushToHistory, handleSaveToLocalStorage]);

  // Keyboard Copy / Paste / Delete bindings
  useEffect(() => {
    const handleGlobalKeys = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || document.activeElement?.getAttribute('contenteditable') === 'true') {
        return;
      }

      // Compare against a lowercased key throughout: `e.key` is uppercase
      // whenever Shift (or CapsLock) is held, so raw `e.key === 'z'` silently
      // dropped every Shift-modified shortcut — Ctrl+Shift+Z did nothing at
      // all despite the Redo button advertising it.
      const key = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;

      // 1. DELETE
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedElementIds.length > 0) {
        e.preventDefault();
        handleDeleteElements(selectedElementIds);
      }

      // 2. COPY (Ctrl+C / Cmd+C)
      if (mod && key === 'c' && selectedElementIds.length > 0) {
        const sources = elements.filter(el => selectedElementIds.includes(el.id));
        if (sources.length > 0) {
          e.preventDefault();
          setCopiedElements(sources);
        }
      }

      // 3. PASTE (Ctrl+V / Cmd+V)
      if (mod && key === 'v' && copiedElements.length > 0) {
        e.preventDefault();
        pushToHistory(pages, elements, preset, isLandscape);

        // Land the elements on their original coordinates — that's the
        // "same layout on the next page" flow, and shifting them used to
        // knock every pasted page out of alignment with the rest of the
        // document. Nudge only when a paste would drop something exactly on
        // top of an element already on the target page (pasting into the
        // page it was copied from, or pasting the same buffer twice), where
        // an invisible perfect overlap would be worse than a small offset.
        const occupied = new Set(
          elements.filter(el => el.pageId === activePageId).map(el => `${el.x},${el.y}`)
        );
        // One shared offset for the whole selection (rather than snapping
        // each element's absolute position independently, which pulled
        // elements up to 10px away from each other and broke the layout).
        // Step up until the whole selection lands clear, so pasting the same
        // buffer repeatedly cascades instead of restacking on one spot.
        const step = snapToGrid ? 30 : 25;
        let offset = 0;
        for (let n = 0; n < 20; n++) {
          if (!copiedElements.some(el => occupied.has(`${el.x + offset},${el.y + offset}`))) break;
          offset += step;
        }
        // Remap old groupIds to fresh ones so pasted elements keep their
        // relative grouping without staying linked to the original elements.
        const groupIdMap = new Map<string, string>();

        const pastedElements: DTPElement[] = copiedElements.map((copied) => {
          const newId = `el-cloned-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
          let newGroupId: string | undefined;
          if (copied.groupId) {
            if (!groupIdMap.has(copied.groupId)) {
              groupIdMap.set(copied.groupId, `group-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`);
            }
            newGroupId = groupIdMap.get(copied.groupId);
          }
          return {
            ...copied,
            id: newId,
            pageId: activePageId,
            groupId: newGroupId,
            x: copied.x + offset,
            y: copied.y + offset,
          };
        });

        const newElements = [...elements, ...pastedElements];
        setElements(newElements);
        setSelectedElementIds(pastedElements.map(el => el.id));
        handleSaveToLocalStorage(projectName, preset, isLandscape, pages, newElements);
      }

      // 4. UNDO (Ctrl+Z) — Shift excluded so it can't also trigger Redo below
      if (mod && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      }

      // 5. REDO (Ctrl+Y / Ctrl+Shift+Z)
      if (mod && (key === 'y' || (key === 'z' && e.shiftKey))) {
        e.preventDefault();
        redo();
      }

      // 6. FULLSCREEN (F11)
      if (e.key === 'F11') {
        e.preventDefault();
        handleToggleFullscreen();
      }

      // 7. DUPLICATE (Ctrl+D / Cmd+D)
      if (mod && key === 'd' && selectedElementIds.length > 0) {
        e.preventDefault();
        pushToHistory(pages, elements, preset, isLandscape);

        const sources = elements.filter(el => selectedElementIds.includes(el.id));
        // Remap old groupIds to fresh ones so duplicates keep their relative
        // grouping without staying linked to the originals.
        const dupGroupIdMap = new Map<string, string>();
        // A single shared offset keeps the duplicated elements in exactly the
        // same arrangement relative to each other; snapping each one's
        // absolute position separately used to skew multi-element selections.
        const dupOffset = snapToGrid ? 30 : 20;
        const duplicated: DTPElement[] = sources.map((src) => {
          let newGroupId: string | undefined;
          if (src.groupId) {
            if (!dupGroupIdMap.has(src.groupId)) {
              dupGroupIdMap.set(src.groupId, `group-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`);
            }
            newGroupId = dupGroupIdMap.get(src.groupId);
          }
          return {
            ...src,
            id: `el-cloned-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            groupId: newGroupId,
            x: src.x + dupOffset,
            y: src.y + dupOffset,
          };
        });

        const newElements = [...elements, ...duplicated];
        setElements(newElements);
        setSelectedElementIds(duplicated.map(el => el.id));
        handleSaveToLocalStorage(projectName, preset, isLandscape, pages, newElements);
      }

      // GROUP (Ctrl+G) / UNGROUP (Ctrl+Shift+G)
      if (mod && key === 'g') {
        e.preventDefault();
        if (e.shiftKey) {
          handleUngroupElements();
        } else {
          handleGroupElements();
        }
      }

      // 8. SELECT ALL on active page (Ctrl+A / Cmd+A)
      if (mod && key === 'a') {
        e.preventDefault();
        const pageElementIds = elements
          .filter(el => el.pageId === activePageId && el.visible)
          .map(el => el.id);
        setSelectedElementIds(pageElementIds);
      }

      // 9. NUDGE with arrow keys is handled by Canvas's own keydown listener
      // (via onUpdateElement, which now groups it into the history burst
      // system below) — this used to be duplicated here, which moved
      // selected elements twice per keypress and double-logged history.
    };

    window.addEventListener('keydown', handleGlobalKeys);
    return () => window.removeEventListener('keydown', handleGlobalKeys);
  }, [selectedElementIds, elements, copiedElements, activePageId, pages, preset, isLandscape, projectName, snapToGrid, pushToHistory, handleSaveToLocalStorage, undo, redo, handleDeleteElements, handleToggleFullscreen, handleGroupElements, handleUngroupElements]);

  return (
    <div
      id="dtp-app-root"
      className={
        isPrinting
          // While printing, drop the viewport-height clipping: it was
          // silently limiting the print engine's output to whatever fit in
          // one screen height (~1 page), even though #dtp-print-container
          // itself correctly laid out every page underneath it — the print
          // engine still respects an ancestor's overflow:hidden + fixed
          // height when deciding how much content exists to paginate.
          ? 'flex flex-col w-full bg-slate-950 font-sans antialiased text-slate-100'
          : 'flex flex-col h-screen w-screen overflow-hidden bg-slate-950 font-sans antialiased text-slate-100'
      }
    >

      {/* Dynamic Export overlay loader */}
      {exporting && (
        <div className="fixed inset-0 bg-slate-950/85 z-[9999] flex flex-col items-center justify-center gap-4 select-none">
          <div className="w-16 h-16 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
          <div className="text-center">
            <h3 className="font-display font-bold text-lg tracking-wide text-white">高品質データをコンパイル中...</h3>
            <p className="text-xs text-slate-400 mt-1 font-mono">{exportProgress}</p>
          </div>
        </div>
      )}

      {/* Editor Main Interface Frame (hidden automatically when native printing) */}
      <div id="dtp-editor-chrome" className={`flex flex-col h-screen w-full relative ${isPrinting ? 'hidden' : ''}`}>
        {/* Top Navbar */}
        <Toolbar
          projectName={projectName}
          setProjectName={(name) => {
            setProjectName(name);
            handleSaveToLocalStorage(name, preset, isLandscape, pages, elements);
          }}
          preset={preset}
          setPreset={(p) => {
            pushToHistory(pages, elements, preset, isLandscape);
            setPreset(p);
            handleSaveToLocalStorage(projectName, p, isLandscape, pages, elements);
            // Auto fit screen after a short layout shift
            setTimeout(() => handleZoomToFit(), 100);
          }}
          isLandscape={isLandscape}
          setIsLandscape={(land) => {
            pushToHistory(pages, elements, preset, isLandscape);
            setIsLandscape(land);
            handleSaveToLocalStorage(projectName, preset, land, pages, elements);
            setTimeout(() => handleZoomToFit(), 100);
          }}
          zoom={zoom}
          setZoom={setZoom}
          zoomToFit={handleZoomToFit}
          onSave={() => {
            handleSaveToLocalStorage(projectName, preset, isLandscape, pages, elements);
            alert('ドキュメントの変更内容がブラウザに正常に保存されました！');
          }}
          onExportJSON={handleExportJSON}
          onImportJSON={handleImportJSON}
          onPrint={handlePrintToPDF}
          onExportPDF={handleExportPDFDirectly}
          onExportPNG={handleExportAsPNG}
          canUndo={canUndo}
          canRedo={canRedo}
          undo={undo}
          redo={redo}
          onClear={handleClearProject}
          snapToGrid={snapToGrid}
          setSnapToGrid={setSnapToGrid}
          pagesCount={pages.filter(p => !p.isMaster).length}
          onAddPage={handleAddPage}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
        />

        {/* Content Workspace split */}
        <div className="flex-1 flex overflow-hidden min-h-0 w-full">
          {/* Left panel: Add element, Layers, Templates */}
          <Sidebar
            activePageId={activePageId}
            setActivePageId={setActivePageId}
            pages={pages}
            elements={elements}
            selectedElementIds={selectedElementIds}
            setSelectedElementIds={setSelectedElementIds}
            onAddElement={handleAddElement}
            onLoadTemplate={handleLoadTemplate}
            userTemplates={userTemplates}
            onSaveAsUserTemplate={handleSaveAsUserTemplate}
            onLoadUserTemplate={handleLoadUserTemplate}
            onDeleteUserTemplate={handleDeleteUserTemplate}
            onAddPage={handleAddPage}
            onDeletePage={handleDeletePage}
            onDuplicatePage={handleDuplicatePage}
            onReorderPages={(p) => {
              setPages(p);
              handleSaveToLocalStorage(projectName, preset, isLandscape, p, elements);
            }}
            onToggleLock={handleToggleLock}
            onToggleVisibility={handleToggleVisibility}
            onDeleteElements={handleDeleteElements}
            onReorderElement={handleReorderElement}
            onAddMasterPage={handleAddMasterPage}
            width={sidebarWidth}
          />

          <ResizeHandle side="left" width={sidebarWidth} setWidth={setSidebarWidth} />

          {/* Center viewport: the drag-and-drop workspace */}
          <Canvas
            preset={preset}
            isLandscape={isLandscape}
            pages={pages}
            elements={elements}
            selectedElementIds={selectedElementIds}
            setSelectedElementIds={setSelectedElementIds}
            activePageId={activePageId}
            setActivePageId={setActivePageId}
            zoom={zoom}
            setZoom={setZoom}
            snapToGrid={snapToGrid}
            onUpdateElement={handleUpdateElement}
            onUpdateElements={handleUpdateElements}
            showMarginGuides={showMarginGuides}
            marginSize={marginSize}
            showGridBackground={showGridBackground}
          />

          <ResizeHandle side="right" width={inspectorWidth} setWidth={setInspectorWidth} />

          {/* Right panel: Inspector properties and styling */}
          <Inspector
            selectedElementIds={selectedElementIds}
            elements={elements}
            onUpdateElement={handleUpdateElement}
            onUpdateElements={handleUpdateElements}
            onDeleteElements={handleDeleteElements}
            onReorderElement={handleReorderElement}
            preset={preset}
            isLandscape={isLandscape}
            activePageId={activePageId}
            pages={pages}
            onUpdatePage={handleUpdatePage}
            onGroupElements={handleGroupElements}
            onUngroupElements={handleUngroupElements}
            showMarginGuides={showMarginGuides}
            setShowMarginGuides={(show) => {
              setShowMarginGuides(show);
              handleSaveToLocalStorage(projectName, preset, isLandscape, pages, elements, show, marginSize, showGridBackground, colorSwatches);
            }}
            marginSize={marginSize}
            setMarginSize={(size) => {
              setMarginSize(size);
              handleSaveToLocalStorage(projectName, preset, isLandscape, pages, elements, showMarginGuides, size, showGridBackground, colorSwatches);
            }}
            showGridBackground={showGridBackground}
            setShowGridBackground={(show) => {
              setShowGridBackground(show);
              handleSaveToLocalStorage(projectName, preset, isLandscape, pages, elements, showMarginGuides, marginSize, show, colorSwatches);
            }}
            colorSwatches={colorSwatches}
            setColorSwatches={(swatches) => {
              setColorSwatches(swatches);
              handleSaveToLocalStorage(projectName, preset, isLandscape, pages, elements, showMarginGuides, marginSize, showGridBackground, swatches);
            }}
            width={inspectorWidth}
          />
        </div>
      </div>

      {/* 
        This is the raw, pure printable target for high-quality printing.
        During normal editing, it is completely hidden.
        When window.print() triggers, CSS media queries @media print hide #dtp-editor-chrome 
        and display ONLY this print-ready page deck so browser's native PDF converter 
        produces razor-sharp vector outputs.
      */}
      <div id="dtp-print-container" className={isPrinting ? 'block' : 'hidden'}>
        {pages.filter((p) => !p.isMaster).map((page, idx, normalPages) => (
          <div
            key={`print-${page.id}`}
            className="dtp-printable-page"
            style={{
              width: isLandscape ? `${PRESETS[preset].height}px` : `${PRESETS[preset].width}px`,
              height: isLandscape ? `${PRESETS[preset].width}px` : `${PRESETS[preset].height}px`,
              backgroundColor: page.backgroundColor,
              pageBreakAfter: idx < normalPages.length - 1 ? 'always' : 'avoid',
              breakAfter: idx < normalPages.length - 1 ? 'page' : 'avoid',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            {getRenderElementsForPage(page, pages, elements).map((el) => (
              <div
                key={`print-el-${el.id}`}
                style={{
                  position: 'absolute',
                  left: `${el.x}px`,
                  top: `${el.y}px`,
                  width: `${el.width}px`,
                  height: `${el.height}px`,
                  transform: `rotate(${el.rotation}deg)`,
                  opacity: el.opacity,
                  boxSizing: 'border-box',
                }}
              >
                <ElementContent
                  element={el}
                  pageIndex={idx + 1}
                  totalPages={normalPages.length}
                  isPrint
                />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
