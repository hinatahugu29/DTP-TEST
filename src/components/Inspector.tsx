import React from 'react';
import { Lock, Sparkles } from 'lucide-react';
import { DTPElement, Page, PagePreset } from '../types';
import {
  computeDistributionChanges,
  computePageAlignmentChanges,
  computeSelectionAlignmentChanges,
  getPageDimensions,
  PageAlignMode,
  SelectionAlignMode,
} from '../utils/geometry';
import { DocumentInspector } from './inspector/DocumentInspector';
import { MultiSelectInspector } from './inspector/MultiSelectInspector';
import { TransformSection } from './inspector/TransformSection';
import { ThreadSection } from './inspector/ThreadSection';
import { getThreadOf } from '../utils/threads';
import { ContentAndTypographySection } from './inspector/ContentAndTypographySection';
import { StyleAndArrangeSection } from './inspector/StyleAndArrangeSection';

interface InspectorProps {
  selectedElementIds: string[];
  elements: DTPElement[];
  onUpdateElement: (id: string, updates: Partial<DTPElement>) => void;
  onUpdateElements: (changes: { id: string; updates: Partial<DTPElement> }[]) => void;
  onDeleteElements: (ids: string[]) => void;
  onReorderElement: (id: string, direction: 'up' | 'down' | 'top' | 'bottom') => void;
  preset: PagePreset;
  isLandscape: boolean;
  activePageId: string;
  pages: Page[];
  onUpdatePage: (id: string, updates: Partial<Page>) => void;
  onGroupElements?: () => void;
  onUngroupElements?: () => void;
  showMarginGuides?: boolean;
  setShowMarginGuides?: (show: boolean) => void;
  marginSize?: number;
  setMarginSize?: (size: number) => void;
  showGridBackground?: boolean;
  setShowGridBackground?: (show: boolean) => void;
  colorSwatches?: string[];
  setColorSwatches?: (swatches: string[]) => void;
  width?: number;
}

export const Inspector: React.FC<InspectorProps> = ({
  selectedElementIds,
  elements,
  onUpdateElement,
  onUpdateElements,
  onDeleteElements,
  onReorderElement,
  preset,
  isLandscape,
  activePageId,
  pages,
  onUpdatePage,
  onGroupElements,
  onUngroupElements,
  showMarginGuides = true,
  setShowMarginGuides,
  marginSize = 15,
  setMarginSize,
  showGridBackground = false,
  setShowGridBackground,
  colorSwatches = [],
  setColorSwatches,
  width,
}) => {
  const selectedElements = elements.filter((el) => selectedElementIds.includes(el.id));
  const selectedElement = selectedElements.length === 1 ? selectedElements[0] : undefined;
  const isMultiSelect = selectedElements.length > 1;
  const activePage = pages.find((p) => p.id === activePageId);

  const { width: pageW, height: pageH } = getPageDimensions(preset, isLandscape);

  const handleAddSwatch = setColorSwatches
    ? (color: string) => setColorSwatches([...colorSwatches, color])
    : undefined;

  const handleAlignToPage = (mode: PageAlignMode) => {
    const changes = computePageAlignmentChanges(selectedElements, mode, preset, isLandscape, marginSize);
    if (changes.length > 0) onUpdateElements(changes);
  };

  const handleAlignToSelection = (mode: SelectionAlignMode) => {
    const changes = computeSelectionAlignmentChanges(selectedElements, mode);
    if (changes.length > 0) onUpdateElements(changes);
  };

  const handleDistribute = (axis: 'horizontal' | 'vertical') => {
    const changes = computeDistributionChanges(selectedElements, axis);
    if (changes.length > 0) onUpdateElements(changes);
  };

  return (
    <aside
      id="dtp-sidebar-right"
      style={{ width: width ?? 320 }}
      className="dtp-no-print shrink-0 bg-slate-900 border-l border-slate-800 flex flex-col h-full text-slate-300 overflow-y-auto select-none"
    >
      {selectedElementIds.length === 0 ? (
        <DocumentInspector
          activePage={activePage}
          preset={preset}
          isLandscape={isLandscape}
          pageW={pageW}
          pageH={pageH}
          onUpdatePage={onUpdatePage}
          showMarginGuides={showMarginGuides}
          setShowMarginGuides={setShowMarginGuides}
          marginSize={marginSize}
          setMarginSize={setMarginSize}
          showGridBackground={showGridBackground}
          setShowGridBackground={setShowGridBackground}
        />
      ) : isMultiSelect ? (
        <MultiSelectInspector
          selectedElements={selectedElements}
          onDeleteAll={() => onDeleteElements(selectedElementIds)}
          onAlignToPage={handleAlignToPage}
          onAlignToSelection={handleAlignToSelection}
          onDistribute={handleDistribute}
          onGroup={onGroupElements}
          onUngroup={onUngroupElements}
          onUpdateAll={(updates) =>
            onUpdateElements(
              selectedElements.filter((el) => !el.locked).map((el) => ({ id: el.id, updates })),
            )
          }
          colorSwatches={colorSwatches}
          onAddSwatch={handleAddSwatch}
        />
      ) : selectedElement ? (
        <div className="p-4 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-1.5">
              <Sparkles size={14} className="text-indigo-400" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-display">
                要素インスペクタ
              </h2>
            </div>
            <span className="text-[10px] px-2 py-0.5 bg-slate-800 rounded border border-slate-700 text-indigo-300 font-bold capitalize font-mono">
              {selectedElement.type}
            </span>
          </div>

          {selectedElement.locked && (
            <div className="bg-amber-600/10 border border-amber-500/20 rounded-lg p-2 flex items-center gap-2 text-xs text-amber-300 font-medium">
              <Lock size={13} />
              <span>編集・移動がロックされています</span>
            </div>
          )}

          <TransformSection
            element={selectedElement}
            onUpdate={(updates) => onUpdateElement(selectedElement.id, updates)}
            onAlignToPage={handleAlignToPage}
            onReorder={(dir) => onReorderElement(selectedElement.id, dir)}
          />

          <ContentAndTypographySection
            // A linked frame edits the text of its whole thread.
            element={
              selectedElement.type === 'text'
                ? { ...selectedElement, text: getThreadOf(elements, selectedElement.id)[0].text }
                : selectedElement
            }
            onUpdate={(updates) => onUpdateElement(selectedElement.id, updates)}
            colorSwatches={colorSwatches}
            onAddSwatch={handleAddSwatch}
          />

          {selectedElement.type === 'text' && (
            <ThreadSection element={selectedElement} elements={elements} pages={pages} />
          )}

          <StyleAndArrangeSection
            element={selectedElement}
            onUpdate={(updates) => onUpdateElement(selectedElement.id, updates)}
            onReorder={(dir) => onReorderElement(selectedElement.id, dir)}
            onDelete={() => onDeleteElements([selectedElement.id])}
            colorSwatches={colorSwatches}
            onAddSwatch={handleAddSwatch}
          />
        </div>
      ) : null}
    </aside>
  );
};
