import React, { useRef } from 'react';
import { 
  Printer, 
  Download, 
  FileDown, 
  FileUp, 
  Undo2, 
  Redo2, 
  ZoomIn, 
  ZoomOut, 
  Maximize2, 
  Trash2, 
  Layers, 
  Save, 
  Grid, 
  Layout, 
  Compass
} from 'lucide-react';
import { PagePreset, PRESETS } from '../types';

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
  onSave: () => void;
  onExportJSON: () => void;
  onImportJSON: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onPrint: () => void;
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
  onSave,
  onExportJSON,
  onImportJSON,
  onPrint,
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

  return (
    <header 
      id="dtp-toolbar" 
      className="dtp-no-print bg-[#161616] border-b border-[#2A2A2A] text-gray-200 px-4 py-2.5 flex flex-col md:flex-row items-center justify-between gap-3 select-none"
    >
      {/* Brand & Project Name */}
      <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-start">
        <div className="flex items-center gap-2">
          <div className="bg-[#D4AF37]/10 p-1.5 rounded-lg text-[#D4AF37] border border-[#D4AF37]/30 shadow-md shadow-black/40">
            <Compass size={18} className="animate-pulse" />
          </div>
          <div>
            <span className="font-display font-light text-sm tracking-widest uppercase text-white">
              DTP <span className="font-bold text-[#D4AF37]">WEB DESIGNER</span>
            </span>
            <span className="text-[10px] block text-gray-500 font-mono">v{__APP_VERSION__}</span>
          </div>
        </div>

        <div className="h-4 w-[1px] bg-[#2A2A2A] hidden md:block"></div>

        {/* Project Title Input */}
        <input
          type="text"
          value={projectName}
          onChange={(e) => setProjectName(e.target.value)}
          className="bg-[#222] border border-[#333] hover:border-[#D4AF37]/50 focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]/50 rounded px-2.5 py-1 text-xs font-medium text-gray-200 focus:outline-none transition w-44 md:w-56 text-ellipsis"
          placeholder="プロジェクト名を入力..."
          title="クリックしてプロジェクト名を変更"
        />
      </div>

      {/* Page Layout Controls */}
      <div className="flex items-center gap-2 flex-wrap justify-center w-full md:w-auto">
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
            {isLandscape ? '横向き (Landscape)' : '縦向き (Portrait)'}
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
          <span>スナップ: {snapToGrid ? 'オン' : 'off'}</span>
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
          + ページ追加 ({pagesCount})
        </button>

        {/* Save / Export / Import */}
        <div className="flex items-center gap-1.5">
          {/* Quick Save */}
          <button
            onClick={onSave}
            className="flex items-center gap-1.5 bg-[#222] hover:bg-[#2A2A2A] border border-[#333] text-gray-200 rounded px-2.5 py-1 text-xs font-semibold cursor-pointer transition"
            title="ブラウザのローカルストレージに保存"
          >
            <Save size={13} className="text-gray-400" />
            <span className="hidden lg:inline">保存</span>
          </button>

          {/* Export JSON / Import JSON */}
          <div className="flex items-center bg-[#222] rounded border border-[#333] p-0.5">
            <button
              onClick={onExportJSON}
              className="p-1.5 text-gray-300 hover:bg-[#2A2A2A] hover:text-[#D4AF37] rounded transition"
              title="プロジェクトをファイルにエクスポート (.json / .dtp)"
            >
              <FileDown size={13} />
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="p-1.5 text-gray-300 hover:bg-[#2A2A2A] hover:text-[#D4AF37] rounded transition"
              title="ファイルからプロジェクトをインポート (.json / .dtp)"
            >
              <FileUp size={13} />
            </button>
            <input
              type="file"
              ref={fileInputRef}
              onChange={onImportJSON}
              accept=".json,.dtp"
              className="hidden"
            />
          </div>

          {/* Export / Print Dropdowns */}
          <div className="flex items-center gap-1">
            {/* Native High-Quality Printing */}
            <button
              onClick={onPrint}
              className="flex items-center gap-1.5 bg-[#222] hover:bg-[#2A2A2A] border border-[#333] text-gray-200 hover:text-white rounded px-3 py-1 text-xs cursor-pointer transition"
              title="ブラウザ印刷ダイアログを開きます。PDF保存を選択すると、超高画質・ベクター形式で出力できます！"
            >
              <Printer size={13} />
              <span>PDF印刷</span>
            </button>

            {/* Canvas-to-PDF download */}
            <button
              onClick={onExportPDF}
              className="flex items-center gap-1 bg-[#D4AF37] hover:bg-amber-400 text-black font-bold rounded px-3 py-1 text-xs shadow-lg cursor-pointer transition"
              title="クライアントサイドで画像を生成し、即時PDFファイルとしてダウンロードします"
            >
              <Download size={13} />
              <span className="hidden xl:inline">即時PDF</span>
            </button>

            {/* PNG export */}
            <button
              onClick={onExportPNG}
              className="flex items-center p-1.5 bg-[#222] hover:bg-[#2A2A2A] text-gray-300 border border-[#333] rounded transition cursor-pointer"
              title="全ページを画像(PNG)としてダウンロード"
            >
              <Download size={13} />
              <span className="text-[10px] font-bold ml-1 hidden lg:inline">PNG</span>
            </button>
          </div>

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

          {/* Clear button */}
          <button
            onClick={onClear}
            className="p-1.5 text-rose-400 hover:text-rose-300 hover:bg-rose-950/40 rounded transition cursor-pointer"
            title="プロジェクトの全データを消去してリセット"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
    </header>
  );
};
