import React from 'react';
import { Settings } from 'lucide-react';
import { Page, PagePreset, PRESETS } from '../../types';
import { VariablesSection } from './VariablesSection';
import { MergeSection, PrintSection } from './OutputSection';

interface DocumentInspectorProps {
  activePage?: Page;
  preset: PagePreset;
  isLandscape: boolean;
  pageW: number;
  pageH: number;
  onUpdatePage: (id: string, updates: Partial<Page>) => void;
  showMarginGuides: boolean;
  setShowMarginGuides?: (show: boolean) => void;
  marginSize: number;
  setMarginSize?: (size: number) => void;
  showGridBackground: boolean;
  setShowGridBackground?: (show: boolean) => void;
}

const SHORTCUTS: [string, string][] = [
  ['ダブルクリック', '内容を大きな画面で編集'],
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
  ['Ctrl + P', '印刷'],
  ['F11', '全画面表示'],
];

const BG_PRESETS = [
  '#ffffff',
  '#f8fafc',
  '#f1f5f9',
  '#faf5ff',
  '#fffbeb',
  '#f0fdf4',
  '#0f172a',
  '#020617',
];

export const DocumentInspector: React.FC<DocumentInspectorProps> = ({
  activePage,
  preset,
  isLandscape,
  pageW,
  pageH,
  onUpdatePage,
  showMarginGuides,
  setShowMarginGuides,
  marginSize,
  setMarginSize,
  showGridBackground,
  setShowGridBackground,
}) => (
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
          <div className="grid grid-cols-4 gap-1 mt-2">
            {BG_PRESETS.map((col) => (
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

          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">マージンガイドを表示</span>
            <input
              type="checkbox"
              checked={showMarginGuides}
              onChange={(e) => setShowMarginGuides?.(e.target.checked)}
              className="rounded border-slate-700 bg-slate-800 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
            />
          </div>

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

        {/* Document Variables */}
        <VariablesSection />

        <MergeSection />

        <PrintSection />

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
              <span className="text-slate-300">
                {pageW === PRESETS[preset].width ? PRESETS[preset].mmWidth : PRESETS[preset].mmHeight}{' '}
                x{' '}
                {pageW === PRESETS[preset].width ? PRESETS[preset].mmHeight : PRESETS[preset].mmWidth}{' '}
                mm
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">寸法 (px):</span>
              <span className="text-slate-300">
                {pageW} x {pageH} px
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">方向:</span>
              <span className="text-slate-300">
                {isLandscape ? '横長 (Landscape)' : '縦長 (Portrait)'}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-slate-950/30 rounded-lg p-3 text-[11px] text-slate-500 leading-relaxed border border-slate-800/60">
          <span className="font-semibold text-indigo-400 block mb-1">🛠️ クイックヘルプ</span>
          キャンバス上のオブジェクトをクリックすると、その要素の位置、テキスト書式、数式パラメータ、画像エフェクトをここで微調整できます。
        </div>

        <div className="bg-slate-950/30 rounded-lg p-3 border border-slate-800/60">
          <span className="font-semibold text-indigo-400 block mb-2 text-[11px]">⌨️ ショートカット</span>
          <div className="space-y-1">
            {SHORTCUTS.map(([keys, label]) => (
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
);
