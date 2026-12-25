import React from 'react';
import { Lock, Sparkles, Trash2 } from 'lucide-react';
import { DTPElement } from '../../types';
import { PageAlignMode, SelectionAlignMode } from '../../utils/geometry';
import { ColorSwatches } from './ColorSwatches';
import { TextStyleBar } from './TextStyleBar';
import { supportsTextStyle } from '../../utils/textStyles';

interface MultiSelectInspectorProps {
  selectedElements: DTPElement[];
  onDeleteAll: () => void;
  onAlignToPage: (mode: PageAlignMode) => void;
  onAlignToSelection: (mode: SelectionAlignMode) => void;
  onDistribute: (axis: 'horizontal' | 'vertical') => void;
  onGroup?: () => void;
  onUngroup?: () => void;
  onUpdateAll: (updates: Partial<DTPElement>) => void;
  colorSwatches: string[];
  onAddSwatch?: (color: string) => void;
}

export const MultiSelectInspector: React.FC<MultiSelectInspectorProps> = ({
  selectedElements,
  onDeleteAll,
  onAlignToPage,
  onAlignToSelection,
  onDistribute,
  onGroup,
  onUngroup,
  onUpdateAll,
  colorSwatches,
  onAddSwatch,
}) => {
  const unlockedCount = selectedElements.filter((el) => !el.locked).length;

  return (
    <div className="p-4 space-y-5">
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center gap-1.5">
          <Sparkles size={14} className="text-indigo-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-display">
            一括編集 ({selectedElements.length}個)
          </h2>
        </div>
        <button
          onClick={onDeleteAll}
          className="text-rose-400 hover:text-rose-300 p-1 rounded hover:bg-rose-950/20 transition cursor-pointer"
          title="選択した要素をすべて削除"
        >
          <Trash2 size={14} />
        </button>
      </div>

      {/* Align to Page */}
      <div className="space-y-2">
        <span className="text-[10px] uppercase font-bold text-slate-500 block">
          ページ基準で整列 (Align to Page)
        </span>
        <div className="flex justify-between gap-1 bg-slate-950/40 p-1.5 rounded-lg border border-slate-800">
          <button onClick={() => onAlignToPage('left')} className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition border border-transparent hover:border-slate-600">左寄せ</button>
          <button onClick={() => onAlignToPage('center')} className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition border border-transparent hover:border-slate-600">水平中央</button>
          <button onClick={() => onAlignToPage('right')} className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition border border-transparent hover:border-slate-600">右寄せ</button>
        </div>
        <div className="flex justify-between gap-1 bg-slate-950/40 p-1.5 rounded-lg border border-slate-800">
          <button onClick={() => onAlignToPage('top')} className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition border border-transparent hover:border-slate-600">上寄せ</button>
          <button onClick={() => onAlignToPage('vcenter')} className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition border border-transparent hover:border-slate-600">垂直中央</button>
          <button onClick={() => onAlignToPage('bottom')} className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition border border-transparent hover:border-slate-600">下寄せ</button>
        </div>
      </div>

      {/* Align to selection & distribute */}
      <div className="space-y-2">
        <span className="text-[10px] uppercase font-bold text-slate-500 block">
          選択範囲で整列・分配 (Align &amp; Distribute)
        </span>
        <div className="flex justify-between gap-1 bg-slate-950/40 p-1.5 rounded-lg border border-slate-800">
          <button onClick={() => onAlignToSelection('left')} className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold cursor-pointer transition border border-transparent hover:border-slate-600" title="選択範囲の左端に揃える">左</button>
          <button onClick={() => onAlignToSelection('hcenter')} className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold cursor-pointer transition border border-transparent hover:border-slate-600" title="水平中央に揃える">中央</button>
          <button onClick={() => onAlignToSelection('right')} className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold cursor-pointer transition border border-transparent hover:border-slate-600" title="選択範囲の右端に揃える">右</button>
          <button onClick={() => onAlignToSelection('top')} className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold cursor-pointer transition border border-transparent hover:border-slate-600" title="選択範囲の上端に揃える">上</button>
          <button onClick={() => onAlignToSelection('vcenter')} className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold cursor-pointer transition border border-transparent hover:border-slate-600" title="垂直中央に揃える">中段</button>
          <button onClick={() => onAlignToSelection('bottom')} className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold cursor-pointer transition border border-transparent hover:border-slate-600" title="選択範囲の下端に揃える">下</button>
        </div>
        <div className="flex justify-between gap-1 bg-slate-950/40 p-1.5 rounded-lg border border-slate-800">
          <button
            onClick={() => onDistribute('horizontal')}
            disabled={unlockedCount < 3}
            className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold cursor-pointer transition border border-transparent hover:border-slate-600 disabled:opacity-40 disabled:cursor-not-allowed"
            title="水平方向に等間隔で分配 (3要素以上)"
          >
            水平に分配
          </button>
          <button
            onClick={() => onDistribute('vertical')}
            disabled={unlockedCount < 3}
            className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold cursor-pointer transition border border-transparent hover:border-slate-600 disabled:opacity-40 disabled:cursor-not-allowed"
            title="垂直方向に等間隔で分配 (3要素以上)"
          >
            垂直に分配
          </button>
        </div>
      </div>

      {/* Group / Ungroup */}
      <div className="space-y-2">
        <span className="text-[10px] uppercase font-bold text-slate-500 block">
          グループ化 (Group)
        </span>
        <div className="flex gap-1.5">
          <button
            onClick={() => onGroup?.()}
            className="flex-1 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded text-[10px] font-bold cursor-pointer transition"
            title="選択した要素をグループ化して一緒に移動できるようにします (Ctrl+G)"
          >
            グループ化
          </button>
          <button
            onClick={() => onUngroup?.()}
            disabled={!selectedElements.some((el) => el.groupId)}
            className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold cursor-pointer transition disabled:opacity-40 disabled:cursor-not-allowed"
            title="選択した要素のグループを解除します (Ctrl+Shift+G)"
          >
            グループ解除
          </button>
        </div>
      </div>

      {/* Opacity */}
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
          onChange={(e) => onUpdateAll({ opacity: parseFloat(e.target.value) || 1 })}
          className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
        />
      </div>

      {/* Background Color */}
      <div className="space-y-2">
        <label className="text-[10px] uppercase font-bold text-slate-500 block">
          共通背景色 (Background)
        </label>
        <div className="flex gap-2">
          <input
            type="color"
            defaultValue="#ffffff"
            onChange={(e) => onUpdateAll({ backgroundColor: e.target.value })}
            className="w-8 h-8 rounded border border-slate-700 cursor-pointer bg-transparent"
          />
          <button
            onClick={() => onUpdateAll({ backgroundColor: 'transparent' })}
            className="px-2 bg-slate-800 hover:bg-slate-700 border border-slate-700/60 rounded text-xs text-slate-300 transition cursor-pointer"
          >
            透明に設定
          </button>
        </div>
        <ColorSwatches
          swatches={colorSwatches}
          currentColor=""
          onSelect={(color) => onUpdateAll({ backgroundColor: color })}
          onAddSwatch={onAddSwatch}
        />
      </div>

      {/* Border Style */}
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
              onChange={(e) => onUpdateAll({ borderWidth: parseInt(e.target.value) || 0 })}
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
              onChange={(e) => onUpdateAll({ borderRadius: parseInt(e.target.value) || 0 })}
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
              onChange={(e) => onUpdateAll({ borderColor: e.target.value })}
              className="w-8 h-8 rounded border border-slate-700 cursor-pointer bg-transparent"
            />
            <select
              onChange={(e) => onUpdateAll({ borderStyle: e.target.value as DTPElement['borderStyle'] })}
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

      {/* Box Shadow */}
      <div className="space-y-2 border-t border-slate-800/80 pt-4">
        <label className="text-[10px] uppercase font-bold text-slate-500 block">
          共通の影 (Box Shadow)
        </label>
        <select
          onChange={(e) => onUpdateAll({ boxShadow: e.target.value as DTPElement['boxShadow'] })}
          className="w-full bg-slate-800 border border-slate-700/60 rounded px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 font-medium"
        >
          <option value="none">影なし (None)</option>
          <option value="sm">弱い影 (Small)</option>
          <option value="md">通常 (Medium)</option>
          <option value="lg">強い影 (Large)</option>
          <option value="xl">非常に強い影 (Extra Large)</option>
        </select>
      </div>

      {selectedElements.some(supportsTextStyle) && (
        <div className="border-t border-slate-800/80 pt-4">
          <TextStyleBar elements={selectedElements.filter(supportsTextStyle)} />
        </div>
      )}

      {/* Quick Lock toggle */}
      <div className="flex gap-2 border-t border-slate-800/80 pt-4">
        <button
          onClick={() => {
            const anyUnlocked = selectedElements.some((el) => !el.locked);
            onUpdateAll({ locked: anyUnlocked });
          }}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700/60 rounded text-xs font-semibold text-slate-200 transition cursor-pointer"
        >
          <Lock size={12} />
          <span>一括ロック切り替え</span>
        </button>
      </div>
    </div>
  );
};
