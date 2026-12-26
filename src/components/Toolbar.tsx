import React, { useRef } from 'react';
import {
  BookOpen,
  ClipboardCopy,
  ClipboardPaste,
  Download,
  FileDown,
  FileImage,
  FileText,
  FileUp,
  FolderOpen,
  Grid,
  History,
  Image as ImageIcon,
  Layers,
  Layout,
  Maximize2,
  Printer,
  Redo2,
  Sparkles,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { DropdownMenu } from './DropdownMenu';
import { PagePreset, PRESETS } from '../types';
import { isTauriRuntime } from '../utils/fileOutput';
import markPressLogo from '../assets/logo.png';

export type SaveStatus = 'saved' | 'saving' | 'error';

const SAVE_STATUS: Record<SaveStatus, { label: string; className: string }> = {
  saved: { label: '自動保存済み', className: 'text-gray-500' },
  saving: { label: '保存中…', className: 'text-gray-400' },
  error: { label: '自動保存に失敗', className: 'text-rose-400 font-semibold' },
};

interface ToolbarProps {
  projectName: string;
  setProjectName: (name: string) => void;
  preset: PagePreset;
  setPreset: (preset: PagePreset) => void;
  isLandscape: boolean;
  setIsLandscape: (landscape: boolean) => void;
  zoom: number;
  setZoom: (zoom: number) => void;
  zoomToFit: () => void;
  saveStatus: SaveStatus;
  onShowHistory: () => void;
  onOpenAiImport: () => void;
  onCopyProjectForAi: () => void;
  onCopyActivePageForAi: () => void;
  onCopyAiGuide: () => void;
  onExportJSON: () => void;
  onImportJSON: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onPrint: () => void;
  /** Only available in the desktop app. */
  onExportVectorPDF?: () => void;
  onExportPDF: () => void;
  onExportPNG: () => void;
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  onClear: () => void;
  snapToGrid: boolean;
  setSnapToGrid: (snap: boolean) => void;
  pagesCount: number;
  onAddPage: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  projectName,
  setProjectName,
  preset,
  setPreset,
  isLandscape,
  setIsLandscape,
  zoom,
  setZoom,
  zoomToFit,
  saveStatus,
  onShowHistory,
  onOpenAiImport,
  onCopyProjectForAi,
  onCopyActivePageForAi,
  onCopyAiGuide,
  onExportJSON,
  onImportJSON,
  onPrint,
  onExportVectorPDF,
  onExportPDF,
  onExportPNG,
  canUndo,
  canRedo,
  undo,
  redo,
  onClear,
  snapToGrid,
  setSnapToGrid,
  pagesCount,
  onAddPage,
  isFullscreen,
  onToggleFullscreen,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isDesktop = isTauriRuntime();

  return (
    <header 
      id="dtp-toolbar" 
      className="dtp-no-print bg-[#161616] border-b border-[#2A2A2A] text-gray-200 px-4 py-2.5 flex flex-col lg:flex-row items-center justify-between gap-3 select-none"
    >
      {/* Brand (browser only) & Project Name */}
      <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-start">
        {!isDesktop && (
          <>
            <div className="flex items-center gap-2">
              <img
                src={markPressLogo}
                alt="MarkPress"
                className="w-7 h-7 rounded object-contain shrink-0"
              />
              <div>
                <span className="hidden xl:inline whitespace-nowrap font-display font-light text-sm tracking-widest uppercase text-white">
                  MARK <span className="font-bold text-[#D4AF37]">PRESS</span>
                </span>
                <span className="text-[10px] block text-gray-500 font-mono">v{__APP_VERSION__}</span>
              </div>
            </div>

            <div className="h-4 w-[1px] bg-[#2A2A2A] hidden md:block"></div>
          </>
        )}

        {/* Project Title Input */}
        <input
          type="text"
          value={projectName}
          onChange={(e) => setProjectName(e.target.value)}
          className={`bg-[#222] border border-[#333] hover:border-[#D4AF37]/50 focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]/50 rounded px-2.5 py-1 text-xs font-medium text-gray-200 focus:outline-none transition text-ellipsis ${
            isDesktop ? 'w-44 xl:w-56' : 'w-36 xl:w-44'
          }`}
          placeholder="プロジェクト名を入力..."
          title="クリックしてプロジェクト名を変更"
        />
        <span
          className={`text-[10px] whitespace-nowrap ${SAVE_STATUS[saveStatus].className}`}
          title="変更はこのPCに自動で保存されます"
          aria-live="polite"
        >
          {SAVE_STATUS[saveStatus].label}
        </span>
        {isDesktop && (
          <span
            className="hidden 2xl:inline text-[10px] text-gray-600 font-mono whitespace-nowrap"
            title={`MarkPress v${__APP_VERSION__}`}
          >
            v{__APP_VERSION__}
          </span>
        )}
      </div>

      {/* Page Layout Controls */}
      <div className="flex items-center gap-2 flex-wrap xl:flex-nowrap justify-center w-full lg:w-auto">
        {/* Preset Select */}
        <div className="flex items-center gap-1 bg-[#222] hover:border-[#D4AF37]/50 rounded px-1.5 py-1 border border-[#333] transition">
          <Layout size={13} className="text-gray-400" />
          <select
            value={preset}
            onChange={(e) => setPreset(e.target.value as PagePreset)}
            className="bg-transparent border-none text-xs font-semibold text-gray-200 focus:outline-none cursor-pointer pr-1"
          >
            {Object.entries(PRESETS).map(([key, dim]) => (
              <option key={key} value={key} className="bg-[#161616] text-gray-200 text-xs py-1">
                {dim.name} ({dim.mmWidth}x{dim.mmHeight}mm)
              </option>
            ))}
          </select>
        </div>

        {/* Orientation switch */}
        <button
          onClick={() => setIsLandscape(!isLandscape)}
          className="flex items-center gap-1.5 bg-[#222] hover:bg-[#2A2A2A] text-gray-200 border border-[#333] rounded px-2.5 py-1 text-xs font-medium cursor-pointer transition focus:border-[#D4AF37]"
          title="縦・横レイアウトの切り替え"
        >
          <span className="text-[10px] font-bold text-[#D4AF37]">
            {isLandscape ? '横向き' : '縦向き'}
          </span>
        </button>

        <div className="h-4 w-[1px] bg-[#2A2A2A]"></div>

        {/* Zoom controls */}
        <div className="flex items-center gap-1 bg-[#222] rounded px-1.5 py-1 border border-[#333]">
          <button
            onClick={() => setZoom(Math.max(0.2, zoom - 0.1))}
            className="p-1 hover:bg-[#2A2A2A] rounded text-gray-300 hover:text-[#D4AF37] transition"
            title="ズームアウト"
          >
            <ZoomOut size={13} />
          </button>
          <span className="text-[11px] font-mono font-medium text-gray-300 w-11 text-center select-none">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={() => setZoom(Math.min(2.5, zoom + 0.1))}
            className="p-1 hover:bg-[#2A2A2A] rounded text-gray-300 hover:text-[#D4AF37] transition"
            title="ズームイン"
          >
            <ZoomIn size={13} />
          </button>
          <button
            onClick={zoomToFit}
            className="p-1 hover:bg-[#2A2A2A] rounded text-gray-400 hover:text-[#D4AF37] transition"
            title="画面に合わせる"
          >
            <Maximize2 size={13} />
          </button>
        </div>

        {/* Grid snapping toggle */}
        <button
          onClick={() => setSnapToGrid(!snapToGrid)}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-medium cursor-pointer transition ${
            snapToGrid 
              ? 'bg-[#D4AF37]/10 border-[#D4AF37] text-[#D4AF37] hover:bg-[#D4AF37]/20' 
              : 'bg-[#222] border-[#333] text-gray-300 hover:bg-[#2A2A2A]'
          }`}
          title="位置とサイズを10pxグリッドにスナップします"
        >
          <Grid size={13} className={snapToGrid ? 'text-[#D4AF37]' : 'text-gray-400'} />
          <span className="whitespace-nowrap">スナップ: {snapToGrid ? 'オン' : 'オフ'}</span>
        </button>
      </div>

      {/* History & Actions */}
      <div className="flex items-center gap-2 w-full md:w-auto justify-end">
        {/* Undo / Redo */}
        <div className="flex items-center bg-[#222] rounded border border-[#333] p-0.5">
          <button
            onClick={undo}
            disabled={!canUndo}
            className={`p-1.5 rounded transition ${
              canUndo ? 'text-gray-200 hover:bg-[#2A2A2A] hover:text-[#D4AF37] cursor-pointer' : 'text-gray-600 cursor-not-allowed'
            }`}
            title="元に戻す (Ctrl+Z)"
          >
            <Undo2 size={14} />
          </button>
          <button
            onClick={redo}
            disabled={!canRedo}
            className={`p-1.5 rounded transition ${
              canRedo ? 'text-gray-200 hover:bg-[#2A2A2A] hover:text-[#D4AF37] cursor-pointer' : 'text-gray-600 cursor-not-allowed'
            }`}
            title="やり直す (Ctrl+Y / Ctrl+Shift+Z)"
          >
            <Redo2 size={14} />
          </button>
        </div>

        <div className="h-4 w-[1px] bg-[#2A2A2A]"></div>

        {/* Multi-page controller info */}
        <button
          onClick={onAddPage}
          className="flex items-center gap-1 bg-[#222] hover:bg-[#2A2A2A] text-gray-200 border border-[#333] hover:border-[#D4AF37]/50 rounded px-2.5 py-1 text-xs font-semibold cursor-pointer transition"
          title="ドキュメントに新しいページを追加"
        >
          <span className="whitespace-nowrap">+ ページ ({pagesCount})</span>
        </button>

        <div className="flex items-center gap-1.5">
          <DropdownMenu
            label="AI連携"
            icon={<Sparkles size={13} className="text-[#D4AF37]" />}
            items={[
              {
                label: 'クリップボードから読み込む',
                hint: '外部AIの回答（JSON）を貼り付けて反映します（Ctrl+Vでも自動検知）',
                icon: <ClipboardPaste size={14} />,
                onSelect: onOpenAiImport,
              },
              {
                label: '現在の文書をAI用にコピー',
                hint: 'デフォルト値を省いたスリムな .dtp JSON をコピーします',
                icon: <ClipboardCopy size={14} />,
                onSelect: onCopyProjectForAi,
                separated: true,
              },
              {
                label: '現在のページだけAI用にコピー',
                hint: 'いま開いているページとマスターだけをスリム JSON でコピー',
                icon: <Layers size={14} />,
                onSelect: onCopyActivePageForAi,
              },
              {
                label: 'AI用ガイド（Skill）をコピー',
                hint: 'ChatGPT / Gemini 等にそのまま渡せる作成ガイド全文をコピー',
                icon: <BookOpen size={14} />,
                onSelect: onCopyAiGuide,
                separated: true,
              },
            ]}
          />

          <DropdownMenu
            label="ファイル"
            icon={<FolderOpen size={13} className="text-gray-400" />}
            items={[
              {
                label: '開く',
                hint: '.dtp / .json ファイルを読み込みます',
                icon: <FileUp size={14} />,
                onSelect: () => fileInputRef.current?.click(),
              },
              {
                label: 'ファイルに保存',
                hint: '別のPCへの移動やバックアップ用の .dtp ファイル',
                icon: <FileDown size={14} />,
                onSelect: onExportJSON,
              },
              {
                label: '版の履歴',
                hint: '上書き前や以前の状態に戻します',
                icon: <History size={14} />,
                onSelect: onShowHistory,
              },
              {
                label: 'すべて消去',
                icon: <Trash2 size={14} />,
                onSelect: onClear,
                danger: true,
                separated: true,
              },
            ]}
          />
          <input
            type="file"
            ref={fileInputRef}
            onChange={onImportJSON}
            accept=".json,.dtp"
            className="hidden"
          />

          <DropdownMenu
            primary
            label="書き出し"
            icon={<Download size={13} />}
            items={[
              ...(onExportVectorPDF
                ? [
                    {
                      label: 'PDF',
                      hint: '文字を選択・検索できる高品質なPDF（おすすめ）',
                      icon: <FileText size={14} />,
                      onSelect: onExportVectorPDF,
                    },
                  ]
                : []),
              {
                label: '印刷',
                hint: onExportVectorPDF
                  ? 'プリンターで印刷します'
                  : 'プリンターで印刷、または文字を選択できるPDFとして保存します',
                icon: <Printer size={14} />,
                onSelect: onPrint,
              },
              {
                label: 'PDF（画像）',
                hint: '各ページを画像にしたPDF。文字は選択できません',
                icon: <FileImage size={14} />,
                onSelect: onExportPDF,
              },
              {
                label: 'PNG画像',
                hint: 'ページごとに1枚ずつ保存します',
                icon: <ImageIcon size={14} />,
                onSelect: onExportPNG,
              },
            ]}
          />

          <div className="h-4 w-[1px] bg-[#2A2A2A]"></div>

          {/* Fullscreen Mode */}
          <button
            onClick={onToggleFullscreen}
            className={`p-1.5 rounded transition cursor-pointer ${
              isFullscreen 
                ? 'bg-indigo-600/20 text-[#D4AF37] border border-[#D4AF37]/30' 
                : 'text-gray-400 hover:text-white hover:bg-slate-800'
            }`}
            title={isFullscreen ? '全画面表示を解除 (F11)' : '全画面表示にする (F11)'}
          >
            <Maximize2 size={13} />
          </button>
        </div>
      </div>
    </header>
  );
};
