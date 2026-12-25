import React from 'react';
import { Eye, EyeOff, Lock, Trash2, Unlock } from 'lucide-react';
import { DTPElement } from '../../types';
import { ColorSwatches } from './ColorSwatches';

interface StyleAndArrangeSectionProps {
  element: DTPElement;
  onUpdate: (updates: Partial<DTPElement>) => void;
  onReorder: (direction: 'up' | 'down' | 'top' | 'bottom') => void;
  onDelete: () => void;
  colorSwatches: string[];
  onAddSwatch?: (color: string) => void;
}

export const StyleAndArrangeSection: React.FC<StyleAndArrangeSectionProps> = ({
  element,
  onUpdate,
  onReorder,
  onDelete,
  colorSwatches,
  onAddSwatch,
}) => {
  const isShape = element.type === 'shape';
  const fillOrBg = isShape ? element.fillColor || '' : element.backgroundColor || '';
  const setFillOrBg = (col: string) => {
    if (isShape) onUpdate({ fillColor: col || 'transparent' });
    else onUpdate({ backgroundColor: col || 'transparent' });
  };

  return (
    <>
      {/* FILL & BORDERS */}
      <div className="space-y-3.5 border-t border-slate-800/80 pt-4">
        <span className="text-[10px] uppercase font-bold text-slate-500 block">
          塗りつぶし &amp; 枠線 (Styles)
        </span>

        <div className="space-y-1.5">
          <label className="text-[9px] text-slate-500 block mb-0.5">
            {isShape ? '塗りつぶし色 (Fill Color)' : '背景色 (Background Color)'}
          </label>
          <div className="flex gap-2">
            <input
              type="color"
              value={fillOrBg && fillOrBg !== 'transparent' ? fillOrBg : '#ffffff'}
              disabled={element.locked}
              onChange={(e) => setFillOrBg(e.target.value)}
              className="w-7 h-7 rounded border border-slate-700 bg-transparent cursor-pointer"
            />
            <input
              type="text"
              value={fillOrBg}
              disabled={element.locked}
              placeholder="Transparent (透明)"
              onChange={(e) => setFillOrBg(e.target.value)}
              className="flex-1 bg-slate-800 border border-slate-700/60 rounded px-2.5 py-1 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500"
            />
          </div>
          <ColorSwatches
            swatches={colorSwatches}
            currentColor={fillOrBg || (isShape ? '#ffffff' : 'transparent')}
            onSelect={setFillOrBg}
            onAddSwatch={onAddSwatch}
            locked={element.locked}
          />
          {!isShape && (
            <button
              onClick={() => onUpdate({ backgroundColor: 'transparent' })}
              disabled={element.locked}
              className="mt-1 text-[9px] text-slate-500 hover:text-slate-300 font-semibold cursor-pointer underline block"
            >
              背景を透明に設定する
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          {!isShape && (
            <div>
              <label className="text-[9px] text-slate-500 block mb-0.5">余白 Padding (px)</label>
              <input
                type="number"
                min="0"
                max="50"
                disabled={element.locked}
                value={element.padding || 0}
                onChange={(e) => onUpdate({ padding: Math.max(0, parseInt(e.target.value) || 0) })}
                className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-slate-200 focus:outline-none focus:border-indigo-500 font-mono"
              />
            </div>
          )}
          {!isShape && element.type !== 'image' && (
            <div>
              <label className="text-[9px] text-slate-500 block mb-0.5">角丸 Radius (px)</label>
              <input
                type="number"
                min="0"
                max="100"
                disabled={element.locked}
                value={element.borderRadius || 0}
                onChange={(e) =>
                  onUpdate({ borderRadius: Math.max(0, parseInt(e.target.value) || 0) })
                }
                className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-slate-200 focus:outline-none focus:border-indigo-500 font-mono"
              />
            </div>
          )}
        </div>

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
                disabled={element.locked}
                value={element.borderWidth || 0}
                onChange={(e) =>
                  onUpdate({
                    borderWidth: Math.max(0, parseInt(e.target.value) || 0),
                    // New elements start with style 'none', which would keep
                    // the border invisible whatever width is entered.
                    ...(!element.borderStyle || element.borderStyle === 'none'
                      ? { borderStyle: 'solid' as const }
                      : {}),
                  })
                }
                className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 font-mono"
              />
            </div>
            <div>
              <label className="text-[9px] text-slate-500 block mb-0.5">種類 (Style)</label>
              <select
                value={element.borderStyle === 'none' ? 'solid' : element.borderStyle || 'solid'}
                disabled={element.locked}
                onChange={(e) =>
                  onUpdate({ borderStyle: e.target.value as DTPElement['borderStyle'] })
                }
                className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
              >
                <option value="solid">Solid (実線)</option>
                <option value="dashed">Dashed (破線)</option>
                <option value="dotted">Dotted (点線)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[9px] text-slate-500 block mb-0.5">
              境界線カラー (Border Color)
            </label>
            <div className="flex gap-2">
              <input
                type="color"
                value={element.borderColor || '#334155'}
                disabled={element.locked}
                onChange={(e) => onUpdate({ borderColor: e.target.value })}
                className="w-7 h-7 rounded border border-slate-700 bg-transparent cursor-pointer"
              />
              <input
                type="text"
                value={element.borderColor || ''}
                disabled={element.locked}
                placeholder="#334155"
                onChange={(e) => onUpdate({ borderColor: e.target.value })}
                className="flex-1 bg-slate-800 border border-slate-700/60 rounded px-2.5 py-1 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <ColorSwatches
              swatches={colorSwatches}
              currentColor={element.borderColor || '#334155'}
              onSelect={(col) => onUpdate({ borderColor: col })}
              onAddSwatch={onAddSwatch}
              locked={element.locked}
            />
          </div>
        </div>

        {!isShape && (
          <div className="border-t border-slate-800/50 pt-3.5">
            <label className="text-[9px] text-slate-500 block mb-1 font-bold uppercase">
              影エフェクト (Shadow)
            </label>
            <select
              value={element.boxShadow || 'none'}
              disabled={element.locked}
              onChange={(e) => onUpdate({ boxShadow: e.target.value as DTPElement['boxShadow'] })}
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

      {/* ARRANGE & LOCK & DELETE */}
      <div className="space-y-3.5 border-t border-slate-800/80 pt-4">
        <span className="text-[10px] uppercase font-bold text-slate-500 block">
          配置と配置管理 (Arrangement)
        </span>

        <div>
          <div className="flex justify-between text-[9px] text-slate-500 mb-0.5">
            <span>透明度 (Opacity)</span>
            <span className="font-mono text-slate-300">{Math.round(element.opacity * 100)}%</span>
          </div>
          <input
            type="range"
            min="10"
            max="100"
            value={element.opacity * 100}
            disabled={element.locked}
            onChange={(e) => onUpdate({ opacity: parseFloat(e.target.value) / 100 })}
            className="w-full h-1 bg-slate-800 rounded appearance-none cursor-pointer accent-indigo-500"
          />
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
          <button
            onClick={() => onUpdate({ locked: !element.locked })}
            className={`flex items-center justify-center gap-2 py-1.5 rounded border transition cursor-pointer ${
              element.locked
                ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300'
                : 'bg-slate-800 border-transparent hover:bg-slate-700/80 text-slate-200'
            }`}
            title={element.locked ? 'ロック解除' : 'ロックして編集を防ぐ'}
          >
            {element.locked ? <Lock size={13} /> : <Unlock size={13} />}
            <span>{element.locked ? 'ロック解除' : '移動を固定'}</span>
          </button>

          <button
            onClick={() => onUpdate({ visible: !element.visible })}
            className={`flex items-center justify-center gap-2 py-1.5 rounded border transition cursor-pointer ${
              !element.visible
                ? 'bg-rose-950/40 border-rose-800 text-rose-300'
                : 'bg-slate-800 border-transparent hover:bg-slate-700/80 text-slate-200'
            }`}
          >
            {element.visible ? <Eye size={13} /> : <EyeOff size={13} />}
            <span>{element.visible ? '非表示に' : '表示する'}</span>
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1">
          {(
            [
              ['top', '最前面', '最前面へ'],
              ['up', '前面', '1つ上へ'],
              ['down', '背面', '1つ下へ'],
              ['bottom', '最背面', '最背面へ'],
            ] as const
          ).map(([dir, label, title]) => (
            <button
              key={dir}
              onClick={() => onReorder(dir)}
              disabled={element.locked}
              className="p-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 rounded text-[9px] font-bold text-center cursor-pointer"
              title={title}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          onClick={onDelete}
          disabled={element.locked}
          className="disabled:opacity-40 disabled:cursor-not-allowed w-full flex items-center justify-center gap-2 bg-rose-600/10 hover:bg-rose-600/25 text-rose-400 border border-rose-900/40 rounded py-2 text-xs font-bold transition cursor-pointer mt-4"
          title="このオブジェクトを削除 (Delete / Backspace)"
        >
          <Trash2 size={13} />
          <span>要素を完全に削除する</span>
        </button>
      </div>
    </>
  );
};
