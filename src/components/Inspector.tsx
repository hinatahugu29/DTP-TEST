import React, { useRef, useLayoutEffect } from 'react';
import { 
  DTPElement, 
  PagePreset, 
  PRESETS, 
  Page, 
  ShapeType 
} from '../types';
import { 
  AlignLeft, 
  AlignCenter, 
  AlignRight, 
  AlignJustify,
  Bold,
  Italic,
  Settings,
  Trash2,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  MoveUp,
  MoveDown,
  ChevronUp,
  ChevronDown,
  ChevronsUp,
  ChevronsDown,
  Sparkles,
  Link,
  Upload,
  Layers,
  Sparkle
} from 'lucide-react';
import { MarkdownToolbar } from './MarkdownToolbar';
import { moveToAdjacentCell, insertRowBelow, EditResult } from '../utils/markdownTable';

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
  const fileInputRef = useRef<HTMLInputElement>(null);
  const contentTextareaRef = useRef<HTMLTextAreaElement>(null);

  // Selection to restore once the textarea has re-rendered with the new text.
  const pendingSelectionRef = useRef<{ start: number; end: number } | null>(null);

  useLayoutEffect(() => {
    const sel = pendingSelectionRef.current;
    if (!sel) return;
    pendingSelectionRef.current = null;
    const ta = contentTextareaRef.current;
    if (!ta) return;
    ta.focus();
    ta.setSelectionRange(sel.start, sel.end);
  });

  /**
   * Push edited Markdown back into the element, then restore the caret. The
   * textarea is controlled, so the selection must be re-applied *after* React
   * commits the new value — otherwise the browser drops the caret at the end.
   */
  const applyMarkdownEdit = (id: string, text: string, start: number, end: number) => {
    const ta = contentTextareaRef.current;
    if (ta && ta.value === text) {
      // Pure caret move (cell navigation): no re-render will follow, so the
      // layout effect would never fire. Apply it directly.
      ta.focus();
      ta.setSelectionRange(start, end);
      return;
    }
    pendingSelectionRef.current = { start, end };
    onUpdateElement(id, { text });
  };

  /** Tab / Shift+Tab / Enter shortcuts while the caret is inside a table. */
  const handleMarkdownKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>, id: string) => {
    const ta = e.currentTarget;
    // A selection spanning cells has no single "current cell" — leave it alone.
    if (ta.selectionStart !== ta.selectionEnd && e.key === 'Enter') return;

    let result: EditResult | null = null;
    if (e.key === 'Tab') {
      result = moveToAdjacentCell(ta.value, ta.selectionStart, e.shiftKey ? -1 : 1);
    } else if (e.key === 'Enter' && !e.shiftKey) {
      result = insertRowBelow(ta.value, ta.selectionStart);
    }
    if (!result) return;

    e.preventDefault();
    applyMarkdownEdit(id, result.text, result.start, result.end);
  };

  const selectedElements = elements.filter(el => selectedElementIds.includes(el.id));
  const selectedElement = selectedElements.length === 1 ? selectedElements[0] : undefined;
  const isMultiSelect = selectedElements.length > 1;

  const updateAllSelected = (updates: Partial<DTPElement>) => {
    // Batched: one onUpdateElement per id meant every bulk edit in this panel
    // (opacity, colors, borders, …) only ever applied to the last element.
    onUpdateElements(selectedElementIds.map(id => ({ id, updates })));
  };

  const activePage = pages.find(p => p.id === activePageId);

  const activeDim = PRESETS[preset];
  const pageW = isLandscape ? activeDim.height : activeDim.width;
  const pageH = isLandscape ? activeDim.width : activeDim.height;

  // Handle image upload and base64 conversion
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedElement) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result && typeof event.target.result === 'string') {
        onUpdateElement(selectedElement.id, {
          imageUrl: event.target.result
        });
      }
    };
    reader.readAsDataURL(file);
  };

  // Helper to align element to page grid boundaries
  const alignElement = (alignment: 'left' | 'center' | 'right' | 'top' | 'vcenter' | 'bottom') => {
    if (selectedElementIds.length === 0) return;

    // Collected and applied in one batch — see onUpdateElements: looping
    // onUpdateElement here meant only the last element ever moved.
    const changes: { id: string; updates: Partial<DTPElement> }[] = [];

    selectedElements.forEach(el => {
      if (el.locked) return;
      let updates: Partial<DTPElement> = {};
      const w = el.width;
      const h = el.height;

      switch (alignment) {
        case 'left':
          updates.x = marginSize * (pageW / PRESETS[preset].mmWidth); // align to customizable margin
          break;
        case 'center':
          updates.x = Math.round((pageW - w) / 2);
          break;
        case 'right':
          updates.x = pageW - w - (marginSize * (pageW / PRESETS[preset].mmWidth));
          break;
        case 'top':
          updates.y = marginSize * (pageW / PRESETS[preset].mmWidth);
          break;
        case 'vcenter':
          updates.y = Math.round((pageH - h) / 2);
          break;
        case 'bottom':
          updates.y = pageH - h - (marginSize * (pageW / PRESETS[preset].mmWidth));
          break;
      }

      changes.push({ id: el.id, updates });
    });

    onUpdateElements(changes);
  };

  // Align selected elements relative to the selection's bounding box.
  const alignToSelection = (mode: 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom') => {
    if (selectedElements.length < 2) return;
    const minX = Math.min(...selectedElements.map(el => el.x));
    const maxX = Math.max(...selectedElements.map(el => el.x + el.width));
    const minY = Math.min(...selectedElements.map(el => el.y));
    const maxY = Math.max(...selectedElements.map(el => el.y + el.height));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;

    onUpdateElements(
      selectedElements
        .filter(el => !el.locked)
        .map(el => {
          switch (mode) {
            case 'left': return { id: el.id, updates: { x: Math.round(minX) } };
            case 'hcenter': return { id: el.id, updates: { x: Math.round(cx - el.width / 2) } };
            case 'right': return { id: el.id, updates: { x: Math.round(maxX - el.width) } };
            case 'top': return { id: el.id, updates: { y: Math.round(minY) } };
            case 'vcenter': return { id: el.id, updates: { y: Math.round(cy - el.height / 2) } };
            case 'bottom': return { id: el.id, updates: { y: Math.round(maxY - el.height) } };
          }
        }),
    );
  };

  // Distribute selected elements so their centers are evenly spaced (needs 3+).
  const distributeSelection = (axis: 'horizontal' | 'vertical') => {
    const items = selectedElements
      .filter(el => !el.locked)
      .sort((a, b) =>
        axis === 'horizontal'
          ? (a.x + a.width / 2) - (b.x + b.width / 2)
          : (a.y + a.height / 2) - (b.y + b.height / 2)
      );
    if (items.length < 3) return;

    const center = (el: DTPElement) =>
      axis === 'horizontal' ? el.x + el.width / 2 : el.y + el.height / 2;
    const firstC = center(items[0]);
    const lastC = center(items[items.length - 1]);
    const step = (lastC - firstC) / (items.length - 1);

    onUpdateElements(
      items.slice(1, -1).map((el, idx) => {
        const targetC = firstC + step * (idx + 1);
        return axis === 'horizontal'
          ? { id: el.id, updates: { x: Math.round(targetC - el.width / 2) } }
          : { id: el.id, updates: { y: Math.round(targetC - el.height / 2) } };
      }),
    );
  };

  const renderSwatches = (currentColor: string, onSelect: (color: string) => void, locked: boolean = false) => {
    return (
      <div className="mt-1.5 space-y-1">
        <div className="flex flex-wrap gap-1">
          {colorSwatches.map((swatch, sIdx) => (
            <button
              key={`${swatch}-${sIdx}`}
              disabled={locked}
              onClick={() => onSelect(swatch)}
              className={`w-5 h-5 rounded border cursor-pointer hover:scale-110 transition flex items-center justify-center ${
                currentColor.toLowerCase() === swatch.toLowerCase()
                  ? 'border-indigo-400 ring-1 ring-indigo-400'
                  : 'border-slate-800 hover:border-slate-600'
              }`}
              style={{ backgroundColor: swatch }}
              title={swatch}
            />
          ))}
          {!locked && currentColor && currentColor !== 'transparent' && !colorSwatches.some(s => s.toLowerCase() === currentColor.toLowerCase()) && (
            <button
              onClick={() => {
                const newSwatches = [...colorSwatches, currentColor];
                setColorSwatches?.(newSwatches);
              }}
              className="px-1.5 h-5 rounded border border-dashed border-indigo-500/50 hover:border-indigo-500 hover:bg-indigo-950/20 text-[9px] text-indigo-400 font-medium cursor-pointer transition flex items-center justify-center"
              title="現在の色をスウォッチに追加"
            >
              + 追加
            </button>
          )}
        </div>
      </div>
    );
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file || !selectedElement) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result && typeof event.target.result === 'string') {
        onUpdateElement(selectedElement.id, {
          imageUrl: event.target.result
        });
      }
    };
    reader.readAsDataURL(file);
  };

  // List of pre-configured Google Fonts in the application
  const fonts = [
    { value: 'sans-serif', label: 'Inter (Sans)' },
    { value: 'display', label: 'Space Grotesk' },
    { value: 'serif', label: 'Playfair Display' },
    { value: 'mono', label: 'JetBrains Mono' },
    { value: '"Yu Gothic", "YuGothic", sans-serif', label: '游ゴシック (Yu Gothic)' },
    { value: '"Yu Mincho", "YuMincho", serif', label: '游明朝 (Yu Mincho)' },
    { value: '"Meiryo", "メイリオ", sans-serif', label: 'メイリオ (Meiryo)' },
    { value: '"Hiragino Kaku Gothic ProN", sans-serif', label: 'ヒラギノ角ゴ (Hiragino)' },
    { value: '"MS Gothic", "ＭＳ ゴシック", sans-serif', label: 'MS ゴシック (MS Gothic)' },
    { value: '"MS Mincho", "ＭＳ 明朝", serif', label: 'MS 明朝 (MS Mincho)' },
  ];

  return (
    <aside
      id="dtp-sidebar-right"
      style={{ width: width ?? 320 }}
      className="dtp-no-print shrink-0 bg-slate-900 border-l border-slate-800 flex flex-col h-full text-slate-300 overflow-y-auto select-none"
    >
      {/* 1. If NO element is selected, show Global Page settings */}
      {selectedElementIds.length === 0 ? (
        <div className="p-4 space-y-5">
          <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
            <Settings size={15} className="text-indigo-400" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-display">
              ドキュメント設定 (Global)
            </h2>
          </div>

          {activePage ? (
            <div className="space-y-4">
              <div>
                <label className="text-[10px] uppercase font-bold text-slate-500 block mb-1">
                  現在のページ名
                </label>
                <input
                  type="text"
                  value={activePage.name}
                  onChange={(e) => onUpdatePage(activePage.id, { name: e.target.value })}
                  className="w-full bg-slate-800 border border-slate-700/60 rounded px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 font-medium"
                />
              </div>

              <div>
                <label className="text-[10px] uppercase font-bold text-slate-500 block mb-1">
                  ページ背景色 (Background)
                </label>
                <div className="flex gap-2">
                  <input
                    type="color"
                    value={activePage.backgroundColor}
                    onChange={(e) => onUpdatePage(activePage.id, { backgroundColor: e.target.value })}
                    className="w-8 h-8 rounded border border-slate-700 cursor-pointer bg-transparent"
                  />
                  <input
                    type="text"
                    value={activePage.backgroundColor}
                    onChange={(e) => onUpdatePage(activePage.id, { backgroundColor: e.target.value })}
                    className="flex-1 bg-slate-800 border border-slate-700/60 rounded px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 font-mono"
                  />
                </div>
                {/* Background Presets */}
                <div className="grid grid-cols-4 gap-1 mt-2">
                  {['#ffffff', '#f8fafc', '#f1f5f9', '#faf5ff', '#fffbeb', '#f0fdf4', '#0f172a', '#020617'].map((col) => (
                    <button
                      key={col}
                      onClick={() => onUpdatePage(activePage.id, { backgroundColor: col })}
                      className="h-5 rounded border border-slate-800/80 cursor-pointer text-[9px] hover:scale-105 transition"
                      style={{ backgroundColor: col }}
                      title={col}
                    />
                  ))}
                </div>
              </div>

              {/* Layout Aids & Safe Margins */}
              <div className="border-t border-slate-800/80 pt-4 space-y-3">
                <span className="text-[10px] uppercase font-bold text-indigo-400 block font-display">
                  レイアウト補助設定 (Guides)
                </span>

                {/* Margin Toggle */}
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">マージンガイドを表示</span>
                  <input
                    type="checkbox"
                    checked={showMarginGuides}
                    onChange={(e) => setShowMarginGuides?.(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-800 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                  />
                </div>

                {/* Margin Size Slider */}
                {showMarginGuides && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] text-slate-500">
                      <span>安全余白サイズ (Margin)</span>
                      <span className="font-mono text-slate-300 font-bold">{marginSize} mm</span>
                    </div>
                    <input
                      type="range"
                      min="5"
                      max="35"
                      step="1"
                      value={marginSize}
                      onChange={(e) => setMarginSize?.(parseInt(e.target.value) || 15)}
                      className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                    />
                  </div>
                )}

                {/* Grid Background Toggle */}
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">グリッド背景を表示</span>
                  <input
                    type="checkbox"
                    checked={showGridBackground}
                    onChange={(e) => setShowGridBackground?.(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-800 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                  />
                </div>
              </div>

              <div className="border-t border-slate-800/80 pt-4 space-y-2">
                <span className="text-[10px] uppercase font-bold text-slate-500 block">
                  ドキュメントサイズ仕様
                </span>
                <div className="bg-slate-950/40 border border-slate-800 rounded p-2.5 space-y-1.5 text-xs font-mono">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Preset:</span>
                    <span className="text-slate-300 font-bold">{preset}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">寸法 (mm):</span>
                    <span className="text-slate-300">{pageW === PRESETS[preset].width ? PRESETS[preset].mmWidth : PRESETS[preset].mmHeight} x {pageW === PRESETS[preset].width ? PRESETS[preset].mmHeight : PRESETS[preset].mmWidth} mm</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">寸法 (px):</span>
                    <span className="text-slate-300">{pageW} x {pageH} px</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">方向:</span>
                    <span className="text-slate-300">{isLandscape ? '横長 (Landscape)' : '縦長 (Portrait)'}</span>
                  </div>
                </div>
              </div>

              <div className="bg-slate-950/30 rounded-lg p-3 text-[11px] text-slate-500 leading-relaxed border border-slate-800/60">
                <span className="font-semibold text-indigo-400 block mb-1">🛠️ クイックヘルプ</span>
                キャンバス上のオブジェクトをクリックすると、その要素の位置、テキスト書式、数式パラメータ、画像エフェクトをここで微調整できます。
              </div>

              {/* Shortcuts were fully implemented but undocumented anywhere in
                  the UI, so most of them were effectively invisible. */}
              <div className="bg-slate-950/30 rounded-lg p-3 border border-slate-800/60">
                <span className="font-semibold text-indigo-400 block mb-2 text-[11px]">⌨️ ショートカット</span>
                <div className="space-y-1">
                  {[
                    ['ドラッグ (余白から)', '範囲選択'],
                    ['Shift + クリック / ドラッグ', '選択に追加'],
                    ['Shift + 移動ドラッグ', 'X / Y 軸に固定'],
                    ['Shift + リサイズ', '縦横比を維持'],
                    ['Shift + 回転', '15° 刻み'],
                    ['Esc', '選択解除'],
                    ['Ctrl + A', 'ページ内を全選択'],
                    ['矢印キー', '1px 移動'],
                    ['Shift + 矢印キー', '10px 移動'],
                    ['Delete / Backspace', '削除'],
                    ['Ctrl + C / V', 'コピー / 貼り付け'],
                    ['Ctrl + D', '複製'],
                    ['Ctrl + G', 'グループ化'],
                    ['Ctrl + Shift + G', 'グループ解除'],
                    ['Ctrl + Z', '元に戻す'],
                    ['Ctrl + Y / Ctrl + Shift + Z', 'やり直す'],
                    ['Ctrl + ホイール', 'ズーム'],
                    ['Shift + ホイール', '横スクロール'],
                    ['中ボタン / Space + ドラッグ', 'キャンバスを移動'],
                    ['F11', '全画面表示'],
                  ].map(([keys, label]) => (
                    <div key={keys} className="flex justify-between items-baseline gap-2">
                      <kbd className="font-mono text-[10px] text-slate-300 bg-slate-900/80 border border-slate-700/60 rounded px-1.5 py-0.5 shrink-0">
                        {keys}
                      </kbd>
                      <span className="text-[10px] text-slate-500 text-right">{label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <p className="text-slate-500 text-xs">ページがありません</p>
          )}
        </div>
      ) : isMultiSelect ? (
        /* 2. MULTI-SELECT CONTROLS */
        <div className="p-4 space-y-5">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-1.5">
              <Sparkles size={14} className="text-indigo-400" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-display">
                一括編集 ({selectedElementIds.length}個)
              </h2>
            </div>
            <button
              onClick={() => onDeleteElements(selectedElementIds)}
              className="text-rose-400 hover:text-rose-300 p-1 rounded hover:bg-rose-950/20 transition cursor-pointer"
              title="選択した要素をすべて削除"
            >
              <Trash2 size={14} />
            </button>
          </div>

          {/* Section: Align */}
          <div className="space-y-2">
            <span className="text-[10px] uppercase font-bold text-slate-500 block">
              ページ基準で整列 (Align to Page)
            </span>
            <div className="flex justify-between gap-1 bg-slate-950/40 p-1.5 rounded-lg border border-slate-800">
              <button onClick={() => alignElement('left')} className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition border border-transparent hover:border-slate-600">左寄せ</button>
              <button onClick={() => alignElement('center')} className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition border border-transparent hover:border-slate-600">水平中央</button>
              <button onClick={() => alignElement('right')} className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition border border-transparent hover:border-slate-600">右寄せ</button>
            </div>
            <div className="flex justify-between gap-1 bg-slate-950/40 p-1.5 rounded-lg border border-slate-800">
              <button onClick={() => alignElement('top')} className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition border border-transparent hover:border-slate-600">上寄せ</button>
              <button onClick={() => alignElement('vcenter')} className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition border border-transparent hover:border-slate-600">垂直中央</button>
              <button onClick={() => alignElement('bottom')} className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition border border-transparent hover:border-slate-600">下寄せ</button>
            </div>
          </div>

          {/* Section: Align to selection & distribute */}
          <div className="space-y-2">
            <span className="text-[10px] uppercase font-bold text-slate-500 block">
              選択範囲で整列・分配 (Align &amp; Distribute)
            </span>
            <div className="flex justify-between gap-1 bg-slate-950/40 p-1.5 rounded-lg border border-slate-800">
              <button onClick={() => alignToSelection('left')} className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold cursor-pointer transition border border-transparent hover:border-slate-600" title="選択範囲の左端に揃える">左</button>
              <button onClick={() => alignToSelection('hcenter')} className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold cursor-pointer transition border border-transparent hover:border-slate-600" title="水平中央に揃える">中央</button>
              <button onClick={() => alignToSelection('right')} className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold cursor-pointer transition border border-transparent hover:border-slate-600" title="選択範囲の右端に揃える">右</button>
              <button onClick={() => alignToSelection('top')} className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold cursor-pointer transition border border-transparent hover:border-slate-600" title="選択範囲の上端に揃える">上</button>
              <button onClick={() => alignToSelection('vcenter')} className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold cursor-pointer transition border border-transparent hover:border-slate-600" title="垂直中央に揃える">中段</button>
              <button onClick={() => alignToSelection('bottom')} className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold cursor-pointer transition border border-transparent hover:border-slate-600" title="選択範囲の下端に揃える">下</button>
            </div>
            <div className="flex justify-between gap-1 bg-slate-950/40 p-1.5 rounded-lg border border-slate-800">
              <button
                onClick={() => distributeSelection('horizontal')}
                disabled={selectedElements.filter(el => !el.locked).length < 3}
                className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold cursor-pointer transition border border-transparent hover:border-slate-600 disabled:opacity-40 disabled:cursor-not-allowed"
                title="水平方向に等間隔で分配 (3要素以上)"
              >水平に分配</button>
              <button
                onClick={() => distributeSelection('vertical')}
                disabled={selectedElements.filter(el => !el.locked).length < 3}
                className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold cursor-pointer transition border border-transparent hover:border-slate-600 disabled:opacity-40 disabled:cursor-not-allowed"
                title="垂直方向に等間隔で分配 (3要素以上)"
              >垂直に分配</button>
            </div>
          </div>

          {/* Section: Group / Ungroup */}
          <div className="space-y-2">
            <span className="text-[10px] uppercase font-bold text-slate-500 block">
              グループ化 (Group)
            </span>
            <div className="flex gap-1.5">
              <button
                onClick={() => onGroupElements?.()}
                className="flex-1 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded text-[10px] font-bold cursor-pointer transition"
                title="選択した要素をグループ化して一緒に移動できるようにします (Ctrl+G)"
              >
                グループ化
              </button>
              <button
                onClick={() => onUngroupElements?.()}
                disabled={!selectedElements.some(el => el.groupId)}
                className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold cursor-pointer transition disabled:opacity-40 disabled:cursor-not-allowed"
                title="選択した要素のグループを解除します (Ctrl+Shift+G)"
              >
                グループ解除
              </button>
            </div>
          </div>

          {/* Section: Opacity */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-[10px] text-slate-500">
              <span>不透明度 (Opacity)</span>
              <span className="font-mono text-slate-300 font-bold">一括設定</span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              defaultValue="1"
              onChange={(e) => updateAllSelected({ opacity: parseFloat(e.target.value) || 1 })}
              className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
            />
          </div>

          {/* Section: Background Color */}
          <div className="space-y-2">
            <label className="text-[10px] uppercase font-bold text-slate-500 block">
              共通背景色 (Background)
            </label>
            <div className="flex gap-2">
              <input
                type="color"
                defaultValue="#ffffff"
                onChange={(e) => updateAllSelected({ backgroundColor: e.target.value })}
                className="w-8 h-8 rounded border border-slate-700 cursor-pointer bg-transparent"
              />
              <button
                onClick={() => updateAllSelected({ backgroundColor: 'transparent' })}
                className="px-2 bg-slate-800 hover:bg-slate-700 border border-slate-700/60 rounded text-xs text-slate-300 transition cursor-pointer"
              >
                透明に設定
              </button>
            </div>
            {renderSwatches('', (color) => updateAllSelected({ backgroundColor: color }))}
          </div>

          {/* Section: Border Style */}
          <div className="space-y-2 border-t border-slate-800/80 pt-4">
            <span className="text-[10px] uppercase font-bold text-slate-500 block">
              共通ボーダー (Borders)
            </span>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="text-[10px] text-slate-500 block mb-0.5">線の太さ (px)</label>
                <input
                  type="number"
                  min="0"
                  max="20"
                  defaultValue="0"
                  onChange={(e) => updateAllSelected({ borderWidth: parseInt(e.target.value) || 0 })}
                  className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 block mb-0.5">角丸 (px)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  defaultValue="0"
                  onChange={(e) => updateAllSelected({ borderRadius: parseInt(e.target.value) || 0 })}
                  className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
            <div>
              <label className="text-[10px] text-slate-500 block mb-0.5">線の色</label>
              <div className="flex gap-2">
                <input
                  type="color"
                  defaultValue="#000000"
                  onChange={(e) => updateAllSelected({ borderColor: e.target.value })}
                  className="w-8 h-8 rounded border border-slate-700 cursor-pointer bg-transparent"
                />
                <select
                  onChange={(e) => updateAllSelected({ borderStyle: e.target.value as any })}
                  className="flex-1 bg-slate-800 border border-slate-700/60 rounded px-2.5 py-1 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 font-medium"
                >
                  <option value="none">線なし (None)</option>
                  <option value="solid">実線 (Solid)</option>
                  <option value="dashed">破線 (Dashed)</option>
                  <option value="dotted">点線 (Dotted)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Section: Box Shadow */}
          <div className="space-y-2 border-t border-slate-800/80 pt-4">
            <label className="text-[10px] uppercase font-bold text-slate-500 block">
              共通の影 (Box Shadow)
            </label>
            <select
              onChange={(e) => updateAllSelected({ boxShadow: e.target.value as any })}
              className="w-full bg-slate-800 border border-slate-700/60 rounded px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 font-medium"
            >
              <option value="none">影なし (None)</option>
              <option value="sm">弱い影 (Small)</option>
              <option value="md">通常 (Medium)</option>
              <option value="lg">強い影 (Large)</option>
              <option value="xl">非常に強い影 (Extra Large)</option>
            </select>
          </div>

          {/* Section: Quick Lock / Visibility toggles */}
          <div className="flex gap-2 border-t border-slate-800/80 pt-4">
            <button
              onClick={() => {
                const anyUnlocked = selectedElements.some(el => !el.locked);
                updateAllSelected({ locked: anyUnlocked });
              }}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700/60 rounded text-xs font-semibold text-slate-200 transition cursor-pointer"
            >
              <Lock size={12} />
              <span>一括ロック切り替え</span>
            </button>
          </div>
        </div>
      ) : selectedElement ? (
        /* 3. ELEMENT SPECIFIC CONTROLS */
        <div className="p-4 space-y-5">
          {/* Header */}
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

          {/* Locked status banner */}
          {selectedElement.locked && (
            <div className="bg-amber-600/10 border border-amber-500/20 rounded-lg p-2 flex items-center gap-2 text-xs text-amber-300 font-medium">
              <Lock size={13} />
              <span>編集・移動がロックされています</span>
            </div>
          )}

          {/* SECTION A: Transform (Coordinates & Size) */}
          <div className="space-y-2">
            <span className="text-[10px] uppercase font-bold text-slate-500 block">
              座標と寸法 (Transform)
            </span>
            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              <div>
                <label className="text-[10px] text-slate-500 block mb-0.5">X位置 (px)</label>
                <input
                  type="number"
                  disabled={selectedElement.locked}
                  value={Math.round(selectedElement.x)}
                  onChange={(e) => onUpdateElement(selectedElement.id, { x: parseFloat(e.target.value) || 0 })}
                  className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-slate-200 focus:outline-none focus:border-indigo-500 disabled:opacity-40"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 block mb-0.5">Y位置 (px)</label>
                <input
                  type="number"
                  disabled={selectedElement.locked}
                  value={Math.round(selectedElement.y)}
                  onChange={(e) => onUpdateElement(selectedElement.id, { y: parseFloat(e.target.value) || 0 })}
                  className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-slate-200 focus:outline-none focus:border-indigo-500 disabled:opacity-40"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 block mb-0.5">幅 Width</label>
                <input
                  type="number"
                  disabled={selectedElement.locked}
                  value={Math.round(selectedElement.width)}
                  onChange={(e) => onUpdateElement(selectedElement.id, { width: Math.max(1, parseFloat(e.target.value) || 1) })}
                  className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-slate-200 focus:outline-none focus:border-indigo-500 disabled:opacity-40"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 block mb-0.5">高さ Height</label>
                <input
                  type="number"
                  disabled={selectedElement.locked}
                  value={Math.round(selectedElement.height)}
                  onChange={(e) => onUpdateElement(selectedElement.id, { height: Math.max(1, parseFloat(e.target.value) || 1) })}
                  className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-slate-200 focus:outline-none focus:border-indigo-500 disabled:opacity-40"
                />
              </div>
            </div>

            {/* Aspect Ratio Lock */}
            {selectedElement.type === 'image' && (
              <div className="flex items-center gap-2 mt-1">
                <input
                  type="checkbox"
                  id="aspect-lock"
                  checked={selectedElement.aspectRatioLocked || false}
                  onChange={(e) => onUpdateElement(selectedElement.id, { aspectRatioLocked: e.target.checked })}
                  className="rounded border-slate-700 bg-slate-800 text-indigo-500 focus:ring-indigo-500"
                />
                <label htmlFor="aspect-lock" className="text-xs text-slate-400 cursor-pointer">
                  アスペクト比を維持してサイズ変更
                </label>
              </div>
            )}

            {/* Rotation slider */}
            <div className="pt-1">
              <div className="flex justify-between text-[10px] text-slate-500 mb-0.5">
                <span>回転角度 (Rotation)</span>
                <span className="font-mono text-slate-300">{selectedElement.rotation}°</span>
              </div>
              <input
                type="range"
                min="0"
                max="360"
                value={selectedElement.rotation}
                disabled={selectedElement.locked}
                onChange={(e) => onUpdateElement(selectedElement.id, { rotation: parseInt(e.target.value) })}
                className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-500 disabled:opacity-40"
              />
            </div>

            {/* Content position within the box (3x3 grid). Not shown for
                image/shape/mermaid/html: like images, those always scale to
                fill their box (see ElementContent), so alignH/alignV would
                be a dead control for them. */}
            {!selectedElement.locked &&
              ['text', 'markdown', 'latex'].includes(selectedElement.type) &&
              (() => {
              const isTextLike = selectedElement.type === 'text' || selectedElement.type === 'markdown';
              const isCentered = selectedElement.type === 'latex';
              const curH: 'left' | 'center' | 'right' = isTextLike
                ? (selectedElement.textAlign === 'center' ? 'center' : selectedElement.textAlign === 'right' ? 'right' : 'left')
                : (selectedElement.alignH ?? (isCentered ? 'center' : 'left'));
              const curV: 'top' | 'center' | 'bottom' = selectedElement.alignV ?? (isCentered ? 'center' : 'top');
              const setBoxAlign = (h: 'left' | 'center' | 'right', v: 'top' | 'center' | 'bottom') => {
                const updates: Partial<DTPElement> = { alignH: h, alignV: v };
                if (isTextLike) updates.textAlign = h;
                onUpdateElement(selectedElement.id, updates);
              };
              const rows: ('top' | 'center' | 'bottom')[] = ['top', 'center', 'bottom'];
              const cols: ('left' | 'center' | 'right')[] = ['left', 'center', 'right'];
              return (
                <div className="pt-2">
                  <span className="text-[9px] text-slate-500 block mb-1">ボックス内配置 (Content Position)</span>
                  <div className="grid grid-cols-3 gap-1 w-[96px]">
                    {rows.flatMap((v) =>
                      cols.map((h) => {
                        const active = curH === h && curV === v;
                        return (
                          <button
                            key={`${v}-${h}`}
                            onClick={() => setBoxAlign(h, v)}
                            title={`${v === 'top' ? '上' : v === 'center' ? '中央' : '下'} / ${h === 'left' ? '左' : h === 'center' ? '中央' : '右'}`}
                            className={`h-7 rounded flex items-center justify-center transition cursor-pointer border ${active ? 'bg-indigo-600 border-indigo-500' : 'bg-slate-800 hover:bg-slate-700 border-transparent'}`}
                          >
                            <span className={`block w-2 h-2 rounded-sm ${active ? 'bg-white' : 'bg-slate-500'}`} />
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Page Align buttons */}
            {!selectedElement.locked && (
              <div className="pt-2">
                <span className="text-[9px] text-slate-500 block mb-1">ページ整列 (Align to Page)</span>
                <div className="grid grid-cols-6 gap-1">
                  <button
                    onClick={() => alignElement('left')}
                    className="p-1 text-[10px] font-bold bg-slate-800 hover:bg-slate-700 rounded transition text-center cursor-pointer"
                    title="左端マージンに整列"
                  >
                    左
                  </button>
                  <button
                    onClick={() => alignElement('center')}
                    className="p-1 text-[10px] font-bold bg-slate-800 hover:bg-slate-700 rounded transition text-center cursor-pointer"
                    title="水平中央に整列"
                  >
                    中
                  </button>
                  <button
                    onClick={() => alignElement('right')}
                    className="p-1 text-[10px] font-bold bg-slate-800 hover:bg-slate-700 rounded transition text-center cursor-pointer"
                    title="右端マージンに整列"
                  >
                    右
                  </button>
                  <button
                    onClick={() => alignElement('top')}
                    className="p-1 text-[10px] font-bold bg-slate-800 hover:bg-slate-700 rounded transition text-center cursor-pointer"
                    title="上端マージンに整列"
                  >
                    上
                  </button>
                  <button
                    onClick={() => alignElement('vcenter')}
                    className="p-1 text-[10px] font-bold bg-slate-800 hover:bg-slate-700 rounded transition text-center cursor-pointer"
                    title="垂直中央に整列"
                  >
                    央
                  </button>
                  <button
                    onClick={() => alignElement('bottom')}
                    className="p-1 text-[10px] font-bold bg-slate-800 hover:bg-slate-700 rounded transition text-center cursor-pointer"
                    title="下端マージンに整列"
                  >
                    下
                  </button>
                </div>
              </div>
            )}

            {/* Stacking Order (Layer) */}
            {!selectedElement.locked && (
              <div className="pt-2">
                <span className="text-[9px] text-slate-500 block mb-1">重ね順 (Stacking Order)</span>
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    onClick={() => onReorderElement(selectedElement.id, 'top')}
                    className="p-1.5 bg-slate-800 hover:bg-slate-700 hover:text-indigo-300 rounded transition flex flex-col items-center justify-center gap-0.5 cursor-pointer text-[10px] font-medium"
                    title="最前面に移動 (Bring to Front)"
                  >
                    <ChevronsUp size={13} className="text-indigo-400" />
                    <span className="text-[8px] text-slate-400">最前面</span>
                  </button>
                  <button
                    onClick={() => onReorderElement(selectedElement.id, 'up')}
                    className="p-1.5 bg-slate-800 hover:bg-slate-700 hover:text-indigo-300 rounded transition flex flex-col items-center justify-center gap-0.5 cursor-pointer text-[10px] font-medium"
                    title="前面に移動 (Bring Forward)"
                  >
                    <ChevronUp size={13} className="text-slate-300" />
                    <span className="text-[8px] text-slate-400">前面へ</span>
                  </button>
                  <button
                    onClick={() => onReorderElement(selectedElement.id, 'down')}
                    className="p-1.5 bg-slate-800 hover:bg-slate-700 hover:text-indigo-300 rounded transition flex flex-col items-center justify-center gap-0.5 cursor-pointer text-[10px] font-medium"
                    title="背面に移動 (Send Backward)"
                  >
                    <ChevronDown size={13} className="text-slate-300" />
                    <span className="text-[8px] text-slate-400">背面へ</span>
                  </button>
                  <button
                    onClick={() => onReorderElement(selectedElement.id, 'bottom')}
                    className="p-1.5 bg-slate-800 hover:bg-slate-700 hover:text-indigo-300 rounded transition flex flex-col items-center justify-center gap-0.5 cursor-pointer text-[10px] font-medium"
                    title="最背面に移動 (Send to Back)"
                  >
                    <ChevronsDown size={13} className="text-indigo-400" />
                    <span className="text-[8px] text-slate-400">最背面</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* SECTION B: CONTENT EDITING (Textarea) */}
          {selectedElement.type !== 'shape' && (
            <div className="space-y-1.5 border-t border-slate-800/80 pt-4">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">
                {selectedElement.type === 'latex' ? '数式コード (LaTeX Code)' : 
                 selectedElement.type === 'markdown' ? 'Markdown入力' : 
                 selectedElement.type === 'html' ? 'カスタムHTML' : 
                 selectedElement.type === 'mermaid' ? 'Mermaidダイヤグラム記述' : 'テキスト内容'}
              </span>
              {selectedElement.type === 'markdown' && (
                <MarkdownToolbar
                  value={selectedElement.text || ''}
                  textareaRef={contentTextareaRef}
                  disabled={selectedElement.locked}
                  onApply={(text, start, end) =>
                    applyMarkdownEdit(selectedElement.id, text, start, end)
                  }
                />
              )}
              <textarea
                ref={contentTextareaRef}
                value={selectedElement.text || ''}
                disabled={selectedElement.locked}
                onChange={(e) => onUpdateElement(selectedElement.id, { text: e.target.value })}
                onKeyDown={
                  selectedElement.type === 'markdown'
                    ? (e) => handleMarkdownKeyDown(e, selectedElement.id)
                    : undefined
                }
                rows={selectedElement.type === 'html' || selectedElement.type === 'markdown' || selectedElement.type === 'mermaid' ? 6 : 4}
                className="w-full bg-slate-950 text-slate-200 border border-slate-800/80 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/50 rounded p-2 text-xs font-mono outline-none resize-y"
                placeholder={
                  selectedElement.type === 'latex' ? 'e.g. \\int e^{-x^2} dx = \\sqrt{\\pi}' : 
                  selectedElement.type === 'markdown' ? '### 見出し\n- 箇条書き\n**太字** `コード`...' : 
                  selectedElement.type === 'html' ? '<div>\n  <h3>Title</h3>\n</div>' : 
                  selectedElement.type === 'mermaid' ? 'graph TD\n  A[開始] --> B(処理)' : '文章を入力してください...'
                }
              />
              {selectedElement.type === 'markdown' && !selectedElement.locked && (
                <p className="text-[9px] text-slate-500 leading-tight">
                  表の中では Tab / Shift+Tab でセル移動、Enter で行追加（空行で Enter は表を抜けます）
                </p>
              )}
            </div>
          )}

          {/* Mermaid Presets Helper */}
          {selectedElement.type === 'mermaid' && !selectedElement.locked && (
            <div className="pt-2 space-y-1">
              <span className="text-[9px] text-slate-500 block">記述プリセット (Quick Templates)</span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => onUpdateElement(selectedElement.id, {
                    text: 'graph TD\n  A[開始] --> B(処理)\n  B --> C{条件}\n  C -->|Yes| D[結果1]\n  C -->|No| E[結果2]'
                  })}
                  className="px-2 py-1 text-[10px] bg-slate-800 hover:bg-slate-700 hover:text-indigo-300 rounded transition text-left truncate cursor-pointer font-medium"
                >
                  📁 フローチャート
                </button>
                <button
                  onClick={() => onUpdateElement(selectedElement.id, {
                    text: 'sequenceDiagram\n  Alice->>John: Hello John, how are you?\n  John-->>Alice: Great!\n  Alice-)John: See you!'
                  })}
                  className="px-2 py-1 text-[10px] bg-slate-800 hover:bg-slate-700 hover:text-indigo-300 rounded transition text-left truncate cursor-pointer font-medium"
                >
                  💬 シーケンス図
                </button>
                <button
                  onClick={() => onUpdateElement(selectedElement.id, {
                    text: 'classDiagram\n  Animal <|-- Duck\n  Animal <|-- Fish\n  Animal : +int age\n  Animal : +isMammal()\n  class Duck{\n    +String hairColor\n    +swim()\n  }'
                  })}
                  className="px-2 py-1 text-[10px] bg-slate-800 hover:bg-slate-700 hover:text-indigo-300 rounded transition text-left truncate cursor-pointer font-medium"
                >
                  📐 クラス図
                </button>
                <button
                  onClick={() => onUpdateElement(selectedElement.id, {
                    text: 'gantt\n  title A Gantt Diagram\n  dateFormat YYYY-MM-DD\n  section Section\n  A task :a1, 2014-01-01, 30d\n  Another task :after a1, 20d'
                  })}
                  className="px-2 py-1 text-[10px] bg-slate-800 hover:bg-slate-700 hover:text-indigo-300 rounded transition text-left truncate cursor-pointer font-medium"
                >
                  📅 ガントチャート
                </button>
                <button
                  onClick={() => onUpdateElement(selectedElement.id, {
                    text: 'stateDiagram-v2\n  [*] --> Still\n  Still --> [*]\n  Still --> Moving\n  Moving --> Still\n  Moving --> Crash\n  Crash --> [*]'
                  })}
                  className="px-2 py-1 text-[10px] bg-slate-800 hover:bg-slate-700 hover:text-indigo-300 rounded transition text-left truncate cursor-pointer font-medium col-span-2"
                >
                  🔄 状態遷移図 (State)
                </button>
              </div>
            </div>
          )}

          {/* SECTION C: TYPOGRAPHY (Only for Text, Markdown, LaTeX, HTML blocks) */}
          {['text', 'markdown', 'latex', 'html'].includes(selectedElement.type) && (
            <div className="space-y-3.5 border-t border-slate-800/80 pt-4">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">
                タイポグラフィ (Typography)
              </span>

              {/* Font Family */}
              {['text', 'markdown'].includes(selectedElement.type) && (
                <div>
                  <label className="text-[9px] text-slate-500 block mb-0.5">フォント種類 (Font Family)</label>
                  <select
                    value={selectedElement.fontFamily || 'sans-serif'}
                    disabled={selectedElement.locked}
                    onChange={(e) => onUpdateElement(selectedElement.id, { fontFamily: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700/60 rounded px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    {fonts.map((f) => (
                      <option key={f.value} value={f.value}>{f.label}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Font Size & Weight */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[9px] text-slate-500 block mb-0.5">サイズ FontSize (px)</label>
                  <input
                    type="number"
                    min="6"
                    max="120"
                    disabled={selectedElement.locked}
                    value={selectedElement.fontSize || 14}
                    onChange={(e) => onUpdateElement(selectedElement.id, { fontSize: parseInt(e.target.value) || 12 })}
                    className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 font-mono"
                  />
                </div>
                {selectedElement.type === 'text' && (
                  <div>
                    <label className="text-[9px] text-slate-500 block mb-0.5">太さ (Weight)</label>
                    <select
                      value={selectedElement.fontWeight || 'normal'}
                      disabled={selectedElement.locked}
                      onChange={(e) => onUpdateElement(selectedElement.id, { fontWeight: e.target.value })}
                      className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="light">Light</option>
                      <option value="normal">Normal</option>
                      <option value="medium">Medium</option>
                      <option value="semibold">Semibold</option>
                      <option value="bold">Bold</option>
                      <option value="black">Black</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Text Align, Italic (Only for Text element) */}
              {selectedElement.type === 'text' && (
                <div className="flex items-center justify-between pt-1">
                  <div className="flex bg-slate-800 rounded p-0.5 border border-slate-700/60">
                    {(['left', 'center', 'right', 'justify'] as const).map((align) => {
                      const icons = {
                        left: <AlignLeft size={13} />,
                        center: <AlignCenter size={13} />,
                        right: <AlignRight size={13} />,
                        justify: <AlignJustify size={13} />
                      };
                      return (
                        <button
                          key={align}
                          onClick={() => onUpdateElement(selectedElement.id, { textAlign: align })}
                          disabled={selectedElement.locked}
                          className={`p-1.5 rounded transition ${selectedElement.textAlign === align ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'}`}
                          title={`テキストを${align === 'left' ? '左揃え' : align === 'center' ? '中央揃え' : align === 'right' ? '右揃え' : '均等割付'}`}
                        >
                          {icons[align]}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex gap-1">
                    <button
                      onClick={() => onUpdateElement(selectedElement.id, { 
                        fontStyle: selectedElement.fontStyle === 'italic' ? 'normal' : 'italic' 
                      })}
                      disabled={selectedElement.locked}
                      className={`p-1.5 rounded border transition cursor-pointer ${
                        selectedElement.fontStyle === 'italic' 
                          ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300 font-bold' 
                          : 'bg-slate-800 border-transparent text-slate-400 hover:text-slate-200'
                      }`}
                      title="イタリック体 (斜体) 切り替え"
                    >
                      <Italic size={13} />
                    </button>
                    <button
                      onClick={() => onUpdateElement(selectedElement.id, { 
                        fontWeight: selectedElement.fontWeight === 'bold' ? 'normal' : 'bold' 
                      })}
                      disabled={selectedElement.locked}
                      className={`p-1.5 rounded border transition cursor-pointer ${
                        selectedElement.fontWeight === 'bold' 
                          ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300 font-bold' 
                          : 'bg-slate-800 border-transparent text-slate-400 hover:text-slate-200'
                      }`}
                      title="ボールド (太字) 切り替え"
                    >
                      <Bold size={13} />
                    </button>
                  </div>
                </div>
              )}

              {/* Text Color & Sizing multipliers */}
              {selectedElement.type === 'text' && (
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="text-[9px] text-slate-500 block mb-0.5">行高 (Line Height)</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0.8"
                      max="3"
                      value={selectedElement.lineHeight || 1.4}
                      disabled={selectedElement.locked}
                      onChange={(e) => onUpdateElement(selectedElement.id, { lineHeight: parseFloat(e.target.value) || 1.4 })}
                      className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-slate-200 focus:outline-none focus:border-indigo-500 font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] text-slate-500 block mb-0.5">字間 (Letter Spacing)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="-2"
                      max="10"
                      value={selectedElement.letterSpacing || 0}
                      disabled={selectedElement.locked}
                      onChange={(e) => onUpdateElement(selectedElement.id, { letterSpacing: parseFloat(e.target.value) || 0 })}
                      className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-slate-200 focus:outline-none focus:border-indigo-500 font-mono"
                    />
                  </div>
                </div>
              )}

              {/* Text Color Picker */}
              {['text', 'markdown', 'latex', 'html'].includes(selectedElement.type) && (
                <div className="space-y-1.5">
                  <label className="text-[9px] text-slate-500 block mb-0.5">文字色 (Text Color)</label>
                  <div className="flex gap-2">
                    <input
                      type="color"
                      value={selectedElement.color || '#000000'}
                      disabled={selectedElement.locked}
                      onChange={(e) => onUpdateElement(selectedElement.id, { color: e.target.value })}
                      className="w-7 h-7 rounded border border-slate-700 bg-transparent cursor-pointer disabled:opacity-40"
                    />
                    <input
                      type="text"
                      value={selectedElement.color || '#000000'}
                      disabled={selectedElement.locked}
                      onChange={(e) => onUpdateElement(selectedElement.id, { color: e.target.value })}
                      className="flex-1 bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500 disabled:opacity-40"
                    />
                  </div>
                  {renderSwatches(selectedElement.color || '#000000', (col) => onUpdateElement(selectedElement.id, { color: col }), selectedElement.locked)}
                </div>
              )}

              {/* Markdown accent colors: inline `code` text and [link](url)
                  text previously had fixed pink/indigo colors with no way to
                  change them. */}
              {selectedElement.type === 'markdown' && (
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1.5">
                    <label className="text-[9px] text-slate-500 block mb-0.5">コード色 (Code Color)</label>
                    <div className="flex gap-2">
                      <input
                        type="color"
                        value={selectedElement.codeColor || '#db2777'}
                        disabled={selectedElement.locked}
                        onChange={(e) => onUpdateElement(selectedElement.id, { codeColor: e.target.value })}
                        className="w-7 h-7 rounded border border-slate-700 bg-transparent cursor-pointer disabled:opacity-40"
                      />
                      <input
                        type="text"
                        value={selectedElement.codeColor || '#db2777'}
                        disabled={selectedElement.locked}
                        onChange={(e) => onUpdateElement(selectedElement.id, { codeColor: e.target.value })}
                        className="flex-1 min-w-0 bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500 disabled:opacity-40"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[9px] text-slate-500 block mb-0.5">リンク色 (Link Color)</label>
                    <div className="flex gap-2">
                      <input
                        type="color"
                        value={selectedElement.linkColor || '#4f46e5'}
                        disabled={selectedElement.locked}
                        onChange={(e) => onUpdateElement(selectedElement.id, { linkColor: e.target.value })}
                        className="w-7 h-7 rounded border border-slate-700 bg-transparent cursor-pointer disabled:opacity-40"
                      />
                      <input
                        type="text"
                        value={selectedElement.linkColor || '#4f46e5'}
                        disabled={selectedElement.locked}
                        onChange={(e) => onUpdateElement(selectedElement.id, { linkColor: e.target.value })}
                        className="flex-1 min-w-0 bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500 disabled:opacity-40"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5 col-span-2">
                    <label className="text-[9px] text-slate-500 block mb-0.5">表ヘッダー色 (Table Header)</label>
                    <div className="flex gap-2">
                      <input
                        type="color"
                        value={selectedElement.tableHeaderColor || '#f1f5f9'}
                        disabled={selectedElement.locked}
                        onChange={(e) => onUpdateElement(selectedElement.id, { tableHeaderColor: e.target.value })}
                        className="w-7 h-7 rounded border border-slate-700 bg-transparent cursor-pointer disabled:opacity-40"
                      />
                      <input
                        type="text"
                        value={selectedElement.tableHeaderColor || '#f1f5f9'}
                        disabled={selectedElement.locked}
                        onChange={(e) => onUpdateElement(selectedElement.id, { tableHeaderColor: e.target.value })}
                        className="flex-1 min-w-0 bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500 disabled:opacity-40"
                      />
                    </div>
                    {renderSwatches(selectedElement.tableHeaderColor || '#f1f5f9', (col) => onUpdateElement(selectedElement.id, { tableHeaderColor: col }), selectedElement.locked)}
                  </div>
                </div>
              )}

              {/* Columns & Wrap (Only for Text & Markdown) */}
              {['text', 'markdown'].includes(selectedElement.type) && (
                <div className="grid grid-cols-2 gap-2 border-t border-slate-800/50 pt-3.5">
                  <div>
                    <label className="text-[9px] text-slate-500 block mb-0.5">段組み (Columns)</label>
                    <select
                      value={selectedElement.columnCount || 1}
                      disabled={selectedElement.locked}
                      onChange={(e) => onUpdateElement(selectedElement.id, { columnCount: parseInt(e.target.value) || 1 })}
                      className="w-full bg-slate-800 border border-slate-700/60 rounded px-2.5 py-1 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
                    >
                      <option value={1}>1段 (標準)</option>
                      <option value={2}>2段組み</option>
                      <option value={3}>3段組み</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[9px] text-slate-500 block mb-0.5">回り込み (Text Wrap)</label>
                    <button
                      onClick={() => onUpdateElement(selectedElement.id, { textWrapEnabled: !selectedElement.textWrapEnabled })}
                      disabled={selectedElement.locked}
                      className={`w-full text-center border rounded px-2.5 py-1 text-xs font-semibold cursor-pointer transition select-none ${
                        selectedElement.textWrapEnabled 
                          ? 'bg-[#D4AF37]/10 border-[#D4AF37] text-[#D4AF37] hover:bg-[#D4AF37]/20'
                          : 'bg-slate-800 border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-700/50'
                      }`}
                      title="重なった画像や図形を自動で回り込みます"
                    >
                      {selectedElement.textWrapEnabled ? '有効 (On)' : '無効 (Off)'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECTION D: IMAGE SPECIFIC (URL & Drop/Click Upload) */}
          {selectedElement.type === 'image' && (
            <div className="space-y-3.5 border-t border-slate-800/80 pt-4">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">
                画像プロパティ (Image properties)
              </span>

              {/* URL field */}
              <div>
                <label className="text-[9px] text-slate-500 block mb-1">画像ウェブURL</label>
                <div className="flex gap-1">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      value={selectedElement.imageUrl || ''}
                      disabled={selectedElement.locked}
                      onChange={(e) => onUpdateElement(selectedElement.id, { imageUrl: e.target.value })}
                      className="w-full bg-slate-800 border border-slate-700/60 rounded pl-7 pr-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 font-mono"
                      placeholder="https://example.com/image.png"
                    />
                    <Link size={11} className="absolute left-2.5 top-2 text-slate-500" />
                  </div>
                </div>
              </div>

              {/* Local Drag/Drop or Select Upload Area */}
              <div>
                <label className="text-[9px] text-slate-500 block mb-1">ローカル画像の追加</label>
                <div
                  onDragOver={handleDragOver}
                  onDrop={handleDrop}
                  onClick={() => !selectedElement.locked && fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-lg p-3.5 text-center transition cursor-pointer flex flex-col items-center justify-center gap-1 ${
                    selectedElement.locked 
                      ? 'border-slate-800 bg-slate-900/20 opacity-40 cursor-not-allowed' 
                      : 'border-slate-700 hover:border-indigo-500 bg-slate-950/20 hover:bg-slate-950/40'
                  }`}
                >
                  <Upload size={16} className="text-slate-500" />
                  <span className="text-[10px] text-slate-300 font-medium">クリックして選択、またはドラッグ＆ドロップ</span>
                  <span className="text-[8px] text-slate-500">PNG, JPG, SVG (1MB以内を推奨)</span>
                </div>
                <input
                  type="file"
                  ref={fileInputRef}
                  disabled={selectedElement.locked}
                  onChange={handleImageUpload}
                  accept="image/*"
                  className="hidden"
                />
              </div>

              {/* Visual CSS filters */}
              {selectedElement.imageFilters && (
                <div className="space-y-2 border-t border-slate-800/60 pt-3">
                  <span className="text-[9px] text-indigo-400 block font-semibold mb-1">
                    フィルター補正 (CSS Filters)
                  </span>
                  
                  {/* Brightness */}
                  <div>
                    <div className="flex justify-between text-[9px] text-slate-500 mb-0.5">
                      <span>明るさ (Brightness)</span>
                      <span>{selectedElement.imageFilters.brightness}%</span>
                    </div>
                    <input
                      type="range"
                      min="50"
                      max="150"
                      value={selectedElement.imageFilters.brightness}
                      disabled={selectedElement.locked}
                      onChange={(e) => onUpdateElement(selectedElement.id, {
                        imageFilters: { ...selectedElement.imageFilters!, brightness: parseInt(e.target.value) }
                      })}
                      className="w-full h-1 bg-slate-800 rounded appearance-none cursor-pointer accent-indigo-500"
                    />
                  </div>

                  {/* Contrast */}
                  <div>
                    <div className="flex justify-between text-[9px] text-slate-500 mb-0.5">
                      <span>コントラスト (Contrast)</span>
                      <span>{selectedElement.imageFilters.contrast}%</span>
                    </div>
                    <input
                      type="range"
                      min="50"
                      max="150"
                      value={selectedElement.imageFilters.contrast}
                      disabled={selectedElement.locked}
                      onChange={(e) => onUpdateElement(selectedElement.id, {
                        imageFilters: { ...selectedElement.imageFilters!, contrast: parseInt(e.target.value) }
                      })}
                      className="w-full h-1 bg-slate-800 rounded appearance-none cursor-pointer accent-indigo-500"
                    />
                  </div>

                  {/* Blur */}
                  <div>
                    <div className="flex justify-between text-[9px] text-slate-500 mb-0.5">
                      <span>ぼかし (Blur)</span>
                      <span>{selectedElement.imageFilters.blur}px</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="10"
                      value={selectedElement.imageFilters.blur}
                      disabled={selectedElement.locked}
                      onChange={(e) => onUpdateElement(selectedElement.id, {
                        imageFilters: { ...selectedElement.imageFilters!, blur: parseInt(e.target.value) }
                      })}
                      className="w-full h-1 bg-slate-800 rounded appearance-none cursor-pointer accent-indigo-500"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECTION E: SHAPES SPECIFIC (Fill & Border) */}
          <div className="space-y-3.5 border-t border-slate-800/80 pt-4">
            <span className="text-[10px] uppercase font-bold text-slate-500 block">
              塗りつぶし & 枠線 (Styles)
            </span>

            {/* Shape Fill / Element Background Color */}
            <div className="space-y-1.5">
              <label className="text-[9px] text-slate-500 block mb-0.5">
                {selectedElement.type === 'shape' ? '塗りつぶし色 (Fill Color)' : '背景色 (Background Color)'}
              </label>
              <div className="flex gap-2">
                <input
                  type="color"
                  value={selectedElement.type === 'shape' ? (selectedElement.fillColor && selectedElement.fillColor !== 'transparent' ? selectedElement.fillColor : '#ffffff') : (selectedElement.backgroundColor && selectedElement.backgroundColor !== 'transparent' ? selectedElement.backgroundColor : '#ffffff')}
                  disabled={selectedElement.locked}
                  onChange={(e) => {
                    const col = e.target.value;
                    if (selectedElement.type === 'shape') {
                      onUpdateElement(selectedElement.id, { fillColor: col });
                    } else {
                      onUpdateElement(selectedElement.id, { backgroundColor: col });
                    }
                  }}
                  className="w-7 h-7 rounded border border-slate-700 bg-transparent cursor-pointer"
                />
                <input
                  type="text"
                  value={selectedElement.type === 'shape' ? (selectedElement.fillColor || '') : (selectedElement.backgroundColor || '')}
                  disabled={selectedElement.locked}
                  placeholder="Transparent (透明)"
                  onChange={(e) => {
                    const col = e.target.value;
                    if (selectedElement.type === 'shape') {
                      onUpdateElement(selectedElement.id, { fillColor: col || 'transparent' });
                    } else {
                      onUpdateElement(selectedElement.id, { backgroundColor: col || 'transparent' });
                    }
                  }}
                  className="flex-1 bg-slate-800 border border-slate-700/60 rounded px-2.5 py-1 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>
              {renderSwatches(
                selectedElement.type === 'shape' ? (selectedElement.fillColor || '#ffffff') : (selectedElement.backgroundColor || 'transparent'),
                (col) => {
                  if (selectedElement.type === 'shape') {
                    onUpdateElement(selectedElement.id, { fillColor: col });
                  } else {
                    onUpdateElement(selectedElement.id, { backgroundColor: col });
                  }
                },
                selectedElement.locked
              )}
              {/* Quick toggle background to transparent */}
              {selectedElement.type !== 'shape' && (
                <button
                  onClick={() => onUpdateElement(selectedElement.id, { backgroundColor: 'transparent' })}
                  disabled={selectedElement.locked}
                  className="mt-1 text-[9px] text-slate-500 hover:text-slate-300 font-semibold cursor-pointer underline block"
                >
                  背景を透明に設定する
                </button>
              )}
            </div>

            {/* Padding & Corner Radius */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              {selectedElement.type !== 'shape' && (
                <div>
                  <label className="text-[9px] text-slate-500 block mb-0.5">余白 Padding (px)</label>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    disabled={selectedElement.locked}
                    value={selectedElement.padding || 0}
                    onChange={(e) => onUpdateElement(selectedElement.id, { padding: Math.max(0, parseInt(e.target.value) || 0) })}
                    className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-slate-200 focus:outline-none focus:border-indigo-500 font-mono"
                  />
                </div>
              )}
              {selectedElement.type !== 'shape' && selectedElement.type !== 'image' && (
                <div>
                  <label className="text-[9px] text-slate-500 block mb-0.5">角丸 Radius (px)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    disabled={selectedElement.locked}
                    value={selectedElement.borderRadius || 0}
                    onChange={(e) => onUpdateElement(selectedElement.id, { borderRadius: Math.max(0, parseInt(e.target.value) || 0) })}
                    className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-slate-200 focus:outline-none focus:border-indigo-500 font-mono"
                  />
                </div>
              )}
            </div>

            {/* Border settings */}
            <div className="border-t border-slate-800/50 pt-3.5 space-y-2">
              <span className="text-[9px] text-slate-500 block font-bold uppercase tracking-wider">
                境界線スタイル (Borders)
              </span>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[9px] text-slate-500 block mb-0.5">太さ Width (px)</label>
                  <input
                    type="number"
                    min="0"
                    max="15"
                    disabled={selectedElement.locked}
                    value={selectedElement.borderWidth || 0}
                    onChange={(e) => onUpdateElement(selectedElement.id, { borderWidth: Math.max(0, parseInt(e.target.value) || 0) })}
                    className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 font-mono"
                  />
                </div>
                <div>
                  <label className="text-[9px] text-slate-500 block mb-0.5">種類 (Style)</label>
                  <select
                    value={selectedElement.borderStyle || 'solid'}
                    disabled={selectedElement.locked}
                    onChange={(e) => onUpdateElement(selectedElement.id, { borderStyle: e.target.value as any })}
                    className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="solid">Solid (実線)</option>
                    <option value="dashed">Dashed (破線)</option>
                    <option value="dotted">Dotted (点線)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[9px] text-slate-500 block mb-0.5">境界線カラー (Border Color)</label>
                <div className="flex gap-2">
                  <input
                    type="color"
                    value={selectedElement.borderColor || '#334155'}
                    disabled={selectedElement.locked}
                    onChange={(e) => onUpdateElement(selectedElement.id, { borderColor: e.target.value })}
                    className="w-7 h-7 rounded border border-slate-700 bg-transparent cursor-pointer"
                  />
                  <input
                    type="text"
                    value={selectedElement.borderColor || ''}
                    disabled={selectedElement.locked}
                    placeholder="#334155"
                    onChange={(e) => onUpdateElement(selectedElement.id, { borderColor: e.target.value })}
                    className="flex-1 bg-slate-800 border border-slate-700/60 rounded px-2.5 py-1 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                {renderSwatches(selectedElement.borderColor || '#334155', (col) => onUpdateElement(selectedElement.id, { borderColor: col }), selectedElement.locked)}
              </div>
            </div>

            {/* Box Shadow */}
            {selectedElement.type !== 'shape' && (
              <div className="border-t border-slate-800/50 pt-3.5">
                <label className="text-[9px] text-slate-500 block mb-1 font-bold uppercase">影エフェクト (Shadow)</label>
                <select
                  value={selectedElement.boxShadow || 'none'}
                  disabled={selectedElement.locked}
                  onChange={(e) => onUpdateElement(selectedElement.id, { boxShadow: e.target.value as any })}
                  className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none"
                >
                  <option value="none">Shadow: None (なし)</option>
                  <option value="sm">Shadow: Small (小)</option>
                  <option value="md">Shadow: Medium (中)</option>
                  <option value="lg">Shadow: Large (大)</option>
                  <option value="xl">Shadow: Extra Large (特大)</option>
                </select>
              </div>
            )}
          </div>

          {/* SECTION F: ARRANGE & LOCK & DELETE */}
          <div className="space-y-3.5 border-t border-slate-800/80 pt-4">
            <span className="text-[10px] uppercase font-bold text-slate-500 block">
              配置と配置管理 (Arrangement)
            </span>

            {/* Opacity slider */}
            <div>
              <div className="flex justify-between text-[9px] text-slate-500 mb-0.5">
                <span>透明度 (Opacity)</span>
                <span className="font-mono text-slate-300">{Math.round(selectedElement.opacity * 100)}%</span>
              </div>
              <input
                type="range"
                min="10"
                max="100"
                value={selectedElement.opacity * 100}
                disabled={selectedElement.locked}
                onChange={(e) => onUpdateElement(selectedElement.id, { opacity: parseFloat(e.target.value) / 100 })}
                className="w-full h-1 bg-slate-800 rounded appearance-none cursor-pointer accent-indigo-500"
              />
            </div>

            {/* Lock, Visibility & Layers buttons */}
            <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
              <button
                onClick={() => onUpdateElement(selectedElement.id, { locked: !selectedElement.locked })}
                className={`flex items-center justify-center gap-2 py-1.5 rounded border transition cursor-pointer ${
                  selectedElement.locked 
                    ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300' 
                    : 'bg-slate-800 border-transparent hover:bg-slate-700/80 text-slate-200'
                }`}
                title={selectedElement.locked ? 'ロック解除' : 'ロックして編集を防ぐ'}
              >
                {selectedElement.locked ? <Lock size={13} /> : <Unlock size={13} />}
                <span>{selectedElement.locked ? 'ロック解除' : '移動を固定'}</span>
              </button>

              <button
                onClick={() => onUpdateElement(selectedElement.id, { visible: !selectedElement.visible })}
                className={`flex items-center justify-center gap-2 py-1.5 rounded border transition cursor-pointer ${
                  !selectedElement.visible 
                    ? 'bg-rose-950/40 border-rose-800 text-rose-300' 
                    : 'bg-slate-800 border-transparent hover:bg-slate-700/80 text-slate-200'
                }`}
              >
                {selectedElement.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                <span>{selectedElement.visible ? '非表示に' : '表示する'}</span>
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1">
              <button
                onClick={() => onReorderElement(selectedElement.id, 'top')}
                disabled={selectedElement.locked}
                className="p-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 rounded text-[9px] font-bold text-center cursor-pointer"
                title="最前面へ"
              >
                最前面
              </button>
              <button
                onClick={() => onReorderElement(selectedElement.id, 'up')}
                disabled={selectedElement.locked}
                className="p-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 rounded text-[9px] font-bold text-center cursor-pointer"
                title="1つ上へ"
              >
                前面
              </button>
              <button
                onClick={() => onReorderElement(selectedElement.id, 'down')}
                disabled={selectedElement.locked}
                className="p-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 rounded text-[9px] font-bold text-center cursor-pointer"
                title="1つ下へ"
              >
                背面
              </button>
              <button
                onClick={() => onReorderElement(selectedElement.id, 'bottom')}
                disabled={selectedElement.locked}
                className="p-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 rounded text-[9px] font-bold text-center cursor-pointer"
                title="最背面へ"
              >
                最背面
              </button>
            </div>

            {/* Delete button */}
            <button
              onClick={() => onDeleteElements([selectedElement.id])}
              className="w-full flex items-center justify-center gap-2 bg-rose-600/10 hover:bg-rose-600/25 text-rose-400 border border-rose-900/40 rounded py-2 text-xs font-bold transition cursor-pointer mt-4"
              title="このオブジェクトを削除 (Delete / Backspace)"
            >
              <Trash2 size={13} />
              <span>要素を完全に削除する</span>
            </button>
          </div>
        </div>
      ) : null}
    </aside>
  );
};
