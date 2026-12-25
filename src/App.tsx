import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Toolbar } from './components/Toolbar';
import { Sidebar } from './components/Sidebar';
import { Canvas } from './components/Canvas';
import { Inspector } from './components/Inspector';
import { ResizeHandle } from './components/ResizeHandle';
import { TEMPLATES } from './utils/templates';
import { ElementContent } from './components/ElementContent';
import { getRenderElementsForPage } from './utils/masterPages';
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
import { useGlobalShortcuts } from './hooks/useGlobalShortcuts';
import { getPageDimensions } from './utils/geometry';

export default function App() {
  // Document state from Zustand store
  const projectName = useDocumentStore((s) => s.projectName);
  const preset = useDocumentStore((s) => s.preset);
  const isLandscape = useDocumentStore((s) => s.isLandscape);
  const pages = useDocumentStore((s) => s.pages);
  const elements = useDocumentStore((s) => s.elements);
  const variables = useDocumentStore((s) => s.variables);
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
  const reorderPages = useDocumentStore((s) => s.reorderPages);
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
    const timer = setTimeout(() => {
      const data = useDocumentStore.getState().getPersistableData();
      saveProject(data).catch((err) => {
        if (!saveErrorWarnedRef.current) {
          saveErrorWarnedRef.current = true;
          console.error('Failed to save project to IndexedDB:', err);
          alert(
            '自動保存に失敗しました（プライベートブラウジングモード等が原因の可能性があります）。\n' +
              '「JSONエクスポート (.dtp)」でファイルとして保存することをおすすめします。',
          );
        }
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [
    hydrated,
    projectName,
    preset,
    isLandscape,
    pages,
    elements,
    variables,
    showMarginGuides,
    marginSize,
    showGridBackground,
    colorSwatches,
  ]);

  // Export & print handlers
  const {
    exporting,
    exportProgress,
    isPrinting,
    handleExportJSON,
    handleImportJSON,
    handlePrintToPDF,
    handleExportPDFDirectly,
    handleExportAsPNG,
  } = useDocumentExport();

  // Global keyboard, wheel, and clipboard paste listeners
  useGlobalShortcuts(handleToggleFullscreen);

  const { width: pageW, height: pageH } = getPageDimensions(preset, isLandscape);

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
      if (template) loadUserTemplate(template);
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

  const handleSave = useCallback(async () => {
    try {
      await saveProject(useDocumentStore.getState().getPersistableData());
      alert('ドキュメントの変更内容が正常に保存されました！');
    } catch (err) {
      console.error('Manual save failed:', err);
      alert('保存に失敗しました。「エクスポート (.dtp)」でファイルとして保存してください。');
    }
  }, []);

  const handleClearProject = useCallback(() => {
    if (confirm('プロジェクト全体を消去しますか？')) {
      clearProject();
    }
  }, [clearProject]);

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
        <div className="fixed inset-0 bg-slate-950/85 z-[9999] flex flex-col items-center justify-center gap-4 select-none">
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
          onSave={handleSave}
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
            onLoadTemplate={loadTemplate}
            userTemplates={userTemplates}
            onSaveAsUserTemplate={handleSaveAsUserTemplate}
            onLoadUserTemplate={handleLoadUserTemplateById}
            onDeleteUserTemplate={handleDeleteUserTemplate}
            onAddPage={addPage}
            onDeletePage={deletePage}
            onDuplicatePage={duplicatePage}
            onReorderPages={reorderPages}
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

      {/* Print-ready page deck for native vector PDF printing and raster capture */}
      {/* The paper must match the document exactly: with the browser's default
          paper and margins every page spills over onto an extra blank sheet. */}
      <style>{`@page { size: ${pageW}px ${pageH}px; margin: 0; }`}</style>
      <div id="dtp-print-container" className={isPrinting ? 'block' : 'hidden'}>
        {pages
          .filter((p) => !p.isMaster)
          .map((page, idx, normalPages) => (
            <div
              key={`print-${page.id}`}
              className="dtp-printable-page"
              style={{
                width: `${pageW}px`,
                height: `${pageH}px`,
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
                    pageName={page.name}
                    allElements={elements}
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
