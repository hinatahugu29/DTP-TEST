import React, { useState, useEffect, useCallback, useRef } from 'react';
import { SaveStatus, Toolbar } from './components/Toolbar';
import { Sidebar } from './components/Sidebar';
import { Canvas } from './components/Canvas';
import { Inspector } from './components/Inspector';
import { ResizeHandle } from './components/ResizeHandle';
import { TEMPLATES } from './utils/templates';
import { PrintDeck } from './components/PrintDeck';
import { DetachedContentEditor } from './components/DetachedContentEditor';
import { RestorePointsDialog } from './components/RestorePointsDialog';
import { AiApplyAction, AiImportDialog } from './components/AiImportDialog';
import { AI_STANDALONE_GUIDE, serializeProjectForAi } from './utils/aiClipboard';
import { isTauriRuntime } from './utils/fileOutput';
import { getSheetLayout } from './utils/printLayout';
import { loadRestorePoint, saveRestorePoint } from './utils/restorePoints';
import {
  UserTemplate,
  loadProject,
  loadUserTemplates,
  migrateLegacyLocalStorage,
  saveProject,
  saveUserTemplates,
} from './utils/projectStorage';
import { PersistedProjectData, useDocumentStore } from './store/useDocumentStore';
import { useDocumentExport } from './hooks/useDocumentExport';
import { SINGLE_COPY } from './hooks/useThreadSlices';
import { useGlobalShortcuts } from './hooks/useGlobalShortcuts';
import { getPageDimensions } from './utils/geometry';

const RESTORE_POINT_INTERVAL_MS = 10 * 60 * 1000;

/** Keep the current document in the version history. */
const keepRestorePoint = async (reason: string): Promise<void> => {
  try {
    await saveRestorePoint(useDocumentStore.getState().getPersistableData(), reason);
  } catch (err) {
    // Never stand in the way of what the user is actually doing.
    console.error('Failed to save a restore point:', err);
  }
};

const keepBeforeImport = () => void keepRestorePoint('ファイル読み込み前');

export default function App() {
  // Document state from Zustand store
  const projectName = useDocumentStore((s) => s.projectName);
  const preset = useDocumentStore((s) => s.preset);
  const isLandscape = useDocumentStore((s) => s.isLandscape);
  const pages = useDocumentStore((s) => s.pages);
  const elements = useDocumentStore((s) => s.elements);
  const variables = useDocumentStore((s) => s.variables);
  const textStyles = useDocumentStore((s) => s.textStyles);
  const printSettings = useDocumentStore((s) => s.printSettings);
  const mergeData = useDocumentStore((s) => s.mergeData);
  const selectedElementIds = useDocumentStore((s) => s.selectedElementIds);
  const activePageId = useDocumentStore((s) => s.activePageId);
  const zoom = useDocumentStore((s) => s.zoom);
  const snapToGrid = useDocumentStore((s) => s.snapToGrid);
  const showMarginGuides = useDocumentStore((s) => s.showMarginGuides);
  const marginSize = useDocumentStore((s) => s.marginSize);
  const showGridBackground = useDocumentStore((s) => s.showGridBackground);
  const colorSwatches = useDocumentStore((s) => s.colorSwatches);
  const canUndo = useDocumentStore((s) => s.past.length > 0);
  const canRedo = useDocumentStore((s) => s.future.length > 0);
  const hydrated = useDocumentStore((s) => s.hydrated);

  // Store actions (stable references)
  const setProjectName = useDocumentStore((s) => s.setProjectName);
  const setPreset = useDocumentStore((s) => s.setPreset);
  const setIsLandscape = useDocumentStore((s) => s.setIsLandscape);
  const setZoom = useDocumentStore((s) => s.setZoom);
  const setSnapToGrid = useDocumentStore((s) => s.setSnapToGrid);
  const setActivePageId = useDocumentStore((s) => s.setActivePageId);
  const setSelectedElementIds = useDocumentStore((s) => s.setSelectedElementIds);
  const setShowMarginGuides = useDocumentStore((s) => s.setShowMarginGuides);
  const setMarginSize = useDocumentStore((s) => s.setMarginSize);
  const setShowGridBackground = useDocumentStore((s) => s.setShowGridBackground);
  const setColorSwatches = useDocumentStore((s) => s.setColorSwatches);
  const addElement = useDocumentStore((s) => s.addElement);
  const updateElement = useDocumentStore((s) => s.updateElement);
  const updateElements = useDocumentStore((s) => s.updateElements);
  const deleteElements = useDocumentStore((s) => s.deleteElements);
  const reorderElement = useDocumentStore((s) => s.reorderElement);
  const toggleLock = useDocumentStore((s) => s.toggleLock);
  const toggleVisibility = useDocumentStore((s) => s.toggleVisibility);
  const groupElements = useDocumentStore((s) => s.groupElements);
  const ungroupElements = useDocumentStore((s) => s.ungroupElements);
  const addPage = useDocumentStore((s) => s.addPage);
  const addMasterPage = useDocumentStore((s) => s.addMasterPage);
  const deletePage = useDocumentStore((s) => s.deletePage);
  const duplicatePage = useDocumentStore((s) => s.duplicatePage);
  const updatePage = useDocumentStore((s) => s.updatePage);
  const movePage = useDocumentStore((s) => s.movePage);
  const loadTemplate = useDocumentStore((s) => s.loadTemplate);
  const loadUserTemplate = useDocumentStore((s) => s.loadUserTemplate);
  const clearProject = useDocumentStore((s) => s.clearProject);
  const undo = useDocumentStore((s) => s.undo);
  const redo = useDocumentStore((s) => s.redo);

  // User templates (stored separately in IndexedDB)
  const [userTemplates, setUserTemplates] = useState<UserTemplate[]>([]);
  useEffect(() => {
    loadUserTemplates()
      .then(setUserTemplates)
      .catch((err) => console.error('Failed to load user templates:', err));
  }, []);

  // Resizable side panels (UI preference)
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

  // Fullscreen management
  const [isFullscreen, setIsFullscreen] = useState(false);
  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement
        .requestFullscreen()
        .then(() => setIsFullscreen(true))
        .catch((err) => console.error(`Fullscreen error: ${err.message}`));
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false));
    }
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  // Initial IndexedDB hydration (with one-time legacy localStorage migration)
  const saveErrorWarnedRef = useRef(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [aiImportState, setAiImportState] = useState<{ open: boolean; initialText: string }>({
    open: false,
    initialText: '',
  });
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 2800);
  }, []);

  useEffect(
    () => () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    },
    [],
  );
  useEffect(() => {
    (async () => {
      let saved: PersistedProjectData | null = null;
      try {
        const migrated = await migrateLegacyLocalStorage();
        saved = (migrated ?? (await loadProject())) as PersistedProjectData | null;
      } catch (err) {
        // Storage unavailable: still open the editor. The first autosave will
        // fail too and warn the user to export a file instead.
        console.error('Failed to load the saved project:', err);
      }
      if (saved && saved.pages) {
        useDocumentStore.getState().hydrateProject(saved);
        void keepRestorePoint('起動時');
      } else {
        const cvTemplate = TEMPLATES.find((t) => t.name.includes('CV'));
        if (cvTemplate) {
          useDocumentStore.getState().hydrateProject({
            projectName: cvTemplate.name,
            preset: cvTemplate.preset,
            isLandscape: cvTemplate.isLandscape,
            pages: cvTemplate.pages,
            elements: cvTemplate.elements(cvTemplate.pages[0].id),
          });
        } else {
          useDocumentStore.getState().markHydrated();
        }
      }
    })();
  }, []);

  // Debounced autosave to IndexedDB whenever persistable document state changes
  useEffect(() => {
    if (!hydrated) return;
    setSaveStatus('saving');
    let superseded = false;
    const timer = setTimeout(() => {
      const data = useDocumentStore.getState().getPersistableData();
      saveProject(data).then(() => {
        if (!superseded) setSaveStatus('saved');
      }).catch((err) => {
        setSaveStatus('error');
        if (!saveErrorWarnedRef.current) {
          saveErrorWarnedRef.current = true;
          console.error('Failed to save project to IndexedDB:', err);
          alert(
            '自動保存に失敗しました（プライベートブラウジングモード等が原因の可能性があります）。\n' +
              '「ファイル」→「ファイルに保存」で .dtp ファイルに保存することをおすすめします。',
          );
        }
      });
    }, 250);
    return () => {
      superseded = true;
      clearTimeout(timer);
    };
  }, [
    hydrated,
    projectName,
    preset,
    isLandscape,
    pages,
    elements,
    variables,
    textStyles,
    printSettings,
    mergeData,
    showMarginGuides,
    marginSize,
    showGridBackground,
    colorSwatches,
  ]);

  useEffect(() => {
    if (!hydrated) return;
    const timer = setInterval(() => void keepRestorePoint('自動'), RESTORE_POINT_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [hydrated]);

  // Export & print handlers
  const {
    exporting,
    exportProgress,
    isPrinting,
    isOutputting,
    handleExportJSON,
    handleImportJSON,
    handlePrintToPDF,
    handleExportVectorPDF,
    handleExportPDFDirectly,
    handleExportAsPNG,
  } = useDocumentExport(keepBeforeImport);

  const handlePasteDtpText = useCallback((rawText: string) => {
    setAiImportState({ open: true, initialText: rawText });
  }, []);

  // Global keyboard, wheel, and clipboard paste listeners
  useGlobalShortcuts(handleToggleFullscreen, handlePrintToPDF, handlePasteDtpText);

  const { width: pageW } = getPageDimensions(preset, isLandscape);
  const sheet = getSheetLayout(preset, isLandscape, printSettings);

  const handleZoomToFit = useCallback(() => {
    // Measure the scroll viewport, not the page area inside it: the latter grows
    // with the zoom level, so fitting to it could never zoom back out.
    const viewport = document.getElementById('dtp-canvas-viewport');
    if (!viewport) return;
    const viewportW = viewport.clientWidth - 148; // vertical ruler + page area padding
    const zoomW = viewportW / pageW;
    setZoom(Math.max(0.3, Math.min(1.5, Math.round(zoomW * 100) / 100)));
  }, [pageW, setZoom]);

  const handleSaveAsUserTemplate = useCallback((name: string) => {
    const s = useDocumentStore.getState();
    const newTemplate: UserTemplate = {
      id: `utpl-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      name,
      createdAt: new Date().toISOString(),
      preset: s.preset,
      isLandscape: s.isLandscape,
      pages: JSON.parse(JSON.stringify(s.pages)),
      elements: JSON.parse(JSON.stringify(s.elements)),
      variables: { ...s.variables },
      textStyles: s.textStyles,
    };
    setUserTemplates((prev) => {
      const updated = [...prev, newTemplate];
      saveUserTemplates(updated);
      return updated;
    });
  }, []);

  const handleLoadUserTemplateById = useCallback(
    (id: string) => {
      const template = userTemplates.find((t) => t.id === id);
      if (!template) return;
      void keepRestorePoint('テンプレート適用前');
      loadUserTemplate(template);
    },
    [userTemplates, loadUserTemplate],
  );

  const handleDeleteUserTemplate = useCallback((id: string) => {
    setUserTemplates((prev) => {
      const updated = prev.filter((t) => t.id !== id);
      saveUserTemplates(updated);
      return updated;
    });
  }, []);

  const handleLoadTemplate = useCallback(
    (name: string) => {
      void keepRestorePoint('テンプレート適用前');
      loadTemplate(name);
    },
    [loadTemplate],
  );

  const handleRestore = useCallback(async (id: string) => {
    const point = await loadRestorePoint(id).catch(() => null);
    if (!point) {
      alert('この版を読み込めませんでした。');
      return;
    }
    await keepRestorePoint('復元前');
    useDocumentStore.getState().importProjectData(point);
    setHistoryOpen(false);
  }, []);

  const handleClearProject = useCallback(() => {
    if (confirm('プロジェクト全体を消去しますか？（「版の履歴」から戻せます）')) {
      void keepRestorePoint('消去前');
      clearProject();
    }
  }, [clearProject]);

  const handleOpenAiImport = useCallback(async () => {
    let initialText = '';
    try {
      const clip = await navigator.clipboard.readText();
      if (clip.trim()) initialText = clip;
    } catch {
      // Clipboard read permission may be unavailable; user can Ctrl+V inside the dialog.
    }
    setAiImportState({ open: true, initialText });
  }, []);

  const handleApplyAiAction = useCallback(
    (action: AiApplyAction) => {
      const store = useDocumentStore.getState();
      if (action.mode === 'replace-project') {
        void keepRestorePoint('AI JSON 読み込み前');
        store.importProjectData(action.data);
        setAiImportState({ open: false, initialText: '' });
        setTimeout(() => handleZoomToFit(), 100);
        showToast(`「${action.data.projectName}」を読み込みました`);
      } else if (action.mode === 'replace-page') {
        void keepRestorePoint('AI ページ差し替え前');
        store.replaceActivePageElements(action.elements, action.pageBackgroundColor);
        setAiImportState({ open: false, initialText: '' });
        showToast(`現在のページを ${action.elements.length} 要素で差し替えました`);
      } else {
        store.appendElementsToActivePage(action.elements);
        setAiImportState({ open: false, initialText: '' });
        showToast(`現在のページに ${action.elements.length} 要素を追加しました`);
      }
    },
    [handleZoomToFit, showToast],
  );

  const copyTextToClipboard = useCallback(
    async (text: string, successMessage: string) => {
      try {
        await navigator.clipboard.writeText(text);
        showToast(successMessage);
      } catch {
        alert('クリップボードへのコピーに失敗しました。ブラウザの権限設定を確認してください。');
      }
    },
    [showToast],
  );

  const handleCopyProjectForAi = useCallback(() => {
    const json = serializeProjectForAi(useDocumentStore.getState().getPersistableData());
    void copyTextToClipboard(json, '現在の文書を AI 用スリム JSON でコピーしました');
  }, [copyTextToClipboard]);

  const handleCopyActivePageForAi = useCallback(() => {
    const s = useDocumentStore.getState();
    const json = serializeProjectForAi(s.getPersistableData(), { onlyPageId: s.activePageId });
    void copyTextToClipboard(json, '現在のページを AI 用スリム JSON でコピーしました');
  }, [copyTextToClipboard]);

  const handleCopyAiGuide = useCallback(() => {
    void copyTextToClipboard(
      AI_STANDALONE_GUIDE,
      'AI 用作成ガイド（Skill）をコピーしました。外部AIにそのまま貼り付けて使えます',
    );
  }, [copyTextToClipboard]);

  const activePageName =
    pages.find((p) => p.id === activePageId)?.name ?? '現在のページ';

  return (
    <div
      id="dtp-app-root"
      className={
        isPrinting
          ? 'flex flex-col w-full bg-slate-950 font-sans antialiased text-slate-100'
          : 'flex flex-col h-screen w-screen overflow-hidden bg-slate-950 font-sans antialiased text-slate-100'
      }
    >
      {/* Dynamic Export overlay loader */}
      {exporting && (
        <div className="dtp-no-print fixed inset-0 bg-slate-950/85 z-[9999] flex flex-col items-center justify-center gap-4 select-none">
          <div className="w-16 h-16 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
          <div className="text-center">
            <h3 className="font-display font-bold text-lg tracking-wide text-white">
              高品質データをコンパイル中...
            </h3>
            <p className="text-xs text-slate-400 mt-1 font-mono">{exportProgress}</p>
          </div>
        </div>
      )}

      {/* Editor Main Interface Frame */}
      <div
        id="dtp-editor-chrome"
        className={`flex flex-col h-screen w-full relative ${isPrinting ? 'hidden' : ''}`}
      >
        <Toolbar
          projectName={projectName}
          setProjectName={setProjectName}
          preset={preset}
          setPreset={(p) => {
            setPreset(p);
            setTimeout(() => handleZoomToFit(), 100);
          }}
          isLandscape={isLandscape}
          setIsLandscape={(land) => {
            setIsLandscape(land);
            setTimeout(() => handleZoomToFit(), 100);
          }}
          zoom={zoom}
          setZoom={setZoom}
          zoomToFit={handleZoomToFit}
          saveStatus={saveStatus}
          onShowHistory={() => setHistoryOpen(true)}
          onOpenAiImport={() => void handleOpenAiImport()}
          onCopyProjectForAi={handleCopyProjectForAi}
          onCopyActivePageForAi={handleCopyActivePageForAi}
          onCopyAiGuide={handleCopyAiGuide}
          onExportJSON={handleExportJSON}
          onImportJSON={handleImportJSON}
          onPrint={handlePrintToPDF}
          onExportVectorPDF={isTauriRuntime() ? handleExportVectorPDF : undefined}
          onExportPDF={handleExportPDFDirectly}
          onExportPNG={handleExportAsPNG}
          canUndo={canUndo}
          canRedo={canRedo}
          undo={undo}
          redo={redo}
          onClear={handleClearProject}
          snapToGrid={snapToGrid}
          setSnapToGrid={setSnapToGrid}
          pagesCount={pages.filter((p) => !p.isMaster).length}
          onAddPage={addPage}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
        />

        <div className="flex-1 flex overflow-hidden min-h-0 w-full">
          <Sidebar
            activePageId={activePageId}
            setActivePageId={setActivePageId}
            pages={pages}
            elements={elements}
            selectedElementIds={selectedElementIds}
            setSelectedElementIds={setSelectedElementIds}
            onAddElement={addElement}
            onLoadTemplate={handleLoadTemplate}
            userTemplates={userTemplates}
            onSaveAsUserTemplate={handleSaveAsUserTemplate}
            onLoadUserTemplate={handleLoadUserTemplateById}
            onDeleteUserTemplate={handleDeleteUserTemplate}
            onAddPage={addPage}
            onDeletePage={deletePage}
            onDuplicatePage={duplicatePage}
            onMovePage={movePage}
            onToggleLock={toggleLock}
            onToggleVisibility={toggleVisibility}
            onDeleteElements={deleteElements}
            onReorderElement={reorderElement}
            onAddMasterPage={addMasterPage}
            width={sidebarWidth}
          />

          <ResizeHandle side="left" width={sidebarWidth} setWidth={setSidebarWidth} />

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
            onUpdateElement={updateElement}
            onUpdateElements={updateElements}
            showMarginGuides={showMarginGuides}
            marginSize={marginSize}
            showGridBackground={showGridBackground}
            bleedMm={printSettings.bleedMm}
          />

          <ResizeHandle side="right" width={inspectorWidth} setWidth={setInspectorWidth} />

          <Inspector
            selectedElementIds={selectedElementIds}
            elements={elements}
            onUpdateElement={updateElement}
            onUpdateElements={updateElements}
            onDeleteElements={deleteElements}
            onReorderElement={reorderElement}
            preset={preset}
            isLandscape={isLandscape}
            activePageId={activePageId}
            pages={pages}
            onUpdatePage={updatePage}
            onGroupElements={groupElements}
            onUngroupElements={ungroupElements}
            showMarginGuides={showMarginGuides}
            setShowMarginGuides={setShowMarginGuides}
            marginSize={marginSize}
            setMarginSize={setMarginSize}
            showGridBackground={showGridBackground}
            setShowGridBackground={setShowGridBackground}
            colorSwatches={colorSwatches}
            setColorSwatches={setColorSwatches}
            width={inspectorWidth}
          />
        </div>
      </div>

      <PrintDeck
        pages={pages}
        elements={elements}
        sheet={sheet}
        cropMarks={printSettings.cropMarks}
        records={isOutputting && mergeData ? mergeData.records : SINGLE_COPY}
        visible={isPrinting}
      />

      <DetachedContentEditor />

      {historyOpen && (
        <RestorePointsDialog
          onRestore={handleRestore}
          onSaveNow={() => keepRestorePoint('手動')}
          onClose={() => setHistoryOpen(false)}
        />
      )}

      {aiImportState.open && (
        <AiImportDialog
          initialText={aiImportState.initialText}
          activePageName={activePageName}
          onApply={handleApplyAiAction}
          onClose={() => setAiImportState({ open: false, initialText: '' })}
        />
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="dtp-no-print fixed bottom-5 right-5 z-[600] bg-slate-900/95 border border-[#D4AF37]/60 text-slate-100 text-xs font-medium px-4 py-2.5 rounded-lg shadow-xl"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
