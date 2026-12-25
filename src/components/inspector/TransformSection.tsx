import React from 'react';
import { ChevronDown, ChevronUp, ChevronsDown, ChevronsUp } from 'lucide-react';
import { DTPElement } from '../../types';
import { PageAlignMode } from '../../utils/geometry';

interface TransformSectionProps {
  element: DTPElement;
  onUpdate: (updates: Partial<DTPElement>) => void;
  onAlignToPage: (mode: PageAlignMode) => void;
  onReorder: (direction: 'up' | 'down' | 'top' | 'bottom') => void;
}

export const TransformSection: React.FC<TransformSectionProps> = ({
  element,
  onUpdate,
  onAlignToPage,
  onReorder,
}) => (
  <div className="space-y-2">
    <span className="text-[10px] uppercase font-bold text-slate-500 block">
      座標と寸法 (Transform)
    </span>
    <div className="grid grid-cols-2 gap-2 text-xs font-mono">
      <div>
        <label className="text-[10px] text-slate-500 block mb-0.5">X位置 (px)</label>
        <input
          type="number"
          disabled={element.locked}
          value={Math.round(element.x)}
          onChange={(e) => onUpdate({ x: parseFloat(e.target.value) || 0 })}
          className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-slate-200 focus:outline-none focus:border-indigo-500 disabled:opacity-40"
        />
      </div>
      <div>
        <label className="text-[10px] text-slate-500 block mb-0.5">Y位置 (px)</label>
        <input
          type="number"
          disabled={element.locked}
          value={Math.round(element.y)}
          onChange={(e) => onUpdate({ y: parseFloat(e.target.value) || 0 })}
          className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-slate-200 focus:outline-none focus:border-indigo-500 disabled:opacity-40"
        />
      </div>
      <div>
        <label className="text-[10px] text-slate-500 block mb-0.5">幅 Width</label>
        <input
          type="number"
          disabled={element.locked}
          value={Math.round(element.width)}
          onChange={(e) => onUpdate({ width: Math.max(1, parseFloat(e.target.value) || 1) })}
          className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-slate-200 focus:outline-none focus:border-indigo-500 disabled:opacity-40"
        />
      </div>
      <div>
        <label className="text-[10px] text-slate-500 block mb-0.5">高さ Height</label>
        <input
          type="number"
          disabled={element.locked}
          value={Math.round(element.height)}
          onChange={(e) => onUpdate({ height: Math.max(1, parseFloat(e.target.value) || 1) })}
          className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-slate-200 focus:outline-none focus:border-indigo-500 disabled:opacity-40"
        />
      </div>
    </div>

    {element.type === 'image' && (
      <div className="flex items-center gap-2 mt-1">
        <input
          type="checkbox"
          id="aspect-lock"
          checked={element.aspectRatioLocked || false}
          onChange={(e) => onUpdate({ aspectRatioLocked: e.target.checked })}
          className="rounded border-slate-700 bg-slate-800 text-indigo-500 focus:ring-indigo-500"
        />
        <label htmlFor="aspect-lock" className="text-xs text-slate-400 cursor-pointer">
          アスペクト比を維持してサイズ変更
        </label>
      </div>
    )}

    <div className="pt-1">
      <div className="flex justify-between text-[10px] text-slate-500 mb-0.5">
        <span>回転角度 (Rotation)</span>
        <span className="font-mono text-slate-300">{element.rotation}°</span>
      </div>
      <input
        type="range"
        min="0"
        max="360"
        value={element.rotation}
        disabled={element.locked}
        onChange={(e) => onUpdate({ rotation: parseInt(e.target.value) })}
        className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-500 disabled:opacity-40"
      />
    </div>

    {/* Content position within the box (3x3 grid) */}
    {!element.locked &&
      ['text', 'markdown', 'latex', 'typst'].includes(element.type) &&
      (() => {
        const isTextLike = element.type === 'text' || element.type === 'markdown';
        const isCentered = element.type === 'latex';
        const curH: 'left' | 'center' | 'right' = isTextLike
          ? element.textAlign === 'center'
            ? 'center'
            : element.textAlign === 'right'
              ? 'right'
              : 'left'
          : (element.alignH ?? (isCentered ? 'center' : 'left'));
        const curV: 'top' | 'center' | 'bottom' = element.alignV ?? (isCentered ? 'center' : 'top');
        const setBoxAlign = (h: 'left' | 'center' | 'right', v: 'top' | 'center' | 'bottom') => {
          const updates: Partial<DTPElement> = { alignH: h, alignV: v };
          if (isTextLike) updates.textAlign = h;
          onUpdate(updates);
        };
        const rows: ('top' | 'center' | 'bottom')[] = ['top', 'center', 'bottom'];
        const cols: ('left' | 'center' | 'right')[] = ['left', 'center', 'right'];
        return (
          <div className="pt-2">
            <span className="text-[9px] text-slate-500 block mb-1">
              ボックス内配置 (Content Position)
            </span>
            <div className="grid grid-cols-3 gap-1 w-[96px]">
              {rows.flatMap((v) =>
                cols.map((h) => {
                  const active = curH === h && curV === v;
                  return (
                    <button
                      key={`${v}-${h}`}
                      onClick={() => setBoxAlign(h, v)}
                      title={`${v === 'top' ? '上' : v === 'center' ? '中央' : '下'} / ${h === 'left' ? '左' : h === 'center' ? '中央' : '右'}`}
                      className={`h-7 rounded flex items-center justify-center transition cursor-pointer border ${
                        active
                          ? 'bg-indigo-600 border-indigo-500'
                          : 'bg-slate-800 hover:bg-slate-700 border-transparent'
                      }`}
                    >
                      <span
                        className={`block w-2 h-2 rounded-sm ${active ? 'bg-white' : 'bg-slate-500'}`}
                      />
                    </button>
                  );
                }),
              )}
            </div>
          </div>
        );
      })()}

    {/* Page Align buttons */}
    {!element.locked && (
      <div className="pt-2">
        <span className="text-[9px] text-slate-500 block mb-1">ページ整列 (Align to Page)</span>
        <div className="grid grid-cols-6 gap-1">
          {(
            [
              ['left', '左', '左端マージンに整列'],
              ['center', '中', '水平中央に整列'],
              ['right', '右', '右端マージンに整列'],
              ['top', '上', '上端マージンに整列'],
              ['vcenter', '央', '垂直中央に整列'],
              ['bottom', '下', '下端マージンに整列'],
            ] as [PageAlignMode, string, string][]
          ).map(([mode, label, title]) => (
            <button
              key={mode}
              onClick={() => onAlignToPage(mode)}
              className="p-1 text-[10px] font-bold bg-slate-800 hover:bg-slate-700 rounded transition text-center cursor-pointer"
              title={title}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    )}

    {/* Stacking Order */}
    {!element.locked && (
      <div className="pt-2">
        <span className="text-[9px] text-slate-500 block mb-1">重ね順 (Stacking Order)</span>
        <div className="grid grid-cols-4 gap-1.5">
          <button
            onClick={() => onReorder('top')}
            className="p-1.5 bg-slate-800 hover:bg-slate-700 hover:text-indigo-300 rounded transition flex flex-col items-center justify-center gap-0.5 cursor-pointer text-[10px] font-medium"
            title="最前面に移動 (Bring to Front)"
          >
            <ChevronsUp size={13} className="text-indigo-400" />
            <span className="text-[8px] text-slate-400">最前面</span>
          </button>
          <button
            onClick={() => onReorder('up')}
            className="p-1.5 bg-slate-800 hover:bg-slate-700 hover:text-indigo-300 rounded transition flex flex-col items-center justify-center gap-0.5 cursor-pointer text-[10px] font-medium"
            title="前面に移動 (Bring Forward)"
          >
            <ChevronUp size={13} className="text-slate-300" />
            <span className="text-[8px] text-slate-400">前面へ</span>
          </button>
          <button
            onClick={() => onReorder('down')}
            className="p-1.5 bg-slate-800 hover:bg-slate-700 hover:text-indigo-300 rounded transition flex flex-col items-center justify-center gap-0.5 cursor-pointer text-[10px] font-medium"
            title="背面に移動 (Send Backward)"
          >
            <ChevronDown size={13} className="text-slate-300" />
            <span className="text-[8px] text-slate-400">背面へ</span>
          </button>
          <button
            onClick={() => onReorder('bottom')}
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
);
