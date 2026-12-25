import React, { useState } from 'react';
import { Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useDocumentStore } from '../../store/useDocumentStore';
import { DTPElement } from '../../types';
import { hasStyleOverrides } from '../../utils/textStyles';

const iconButton =
  'p-1.5 rounded bg-slate-800 border border-slate-700/60 text-slate-300 hover:text-indigo-300 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed';

/** Pick, create and maintain the named text style of one or more elements. */
export const TextStyleBar: React.FC<{ elements: DTPElement[] }> = ({ elements }) => {
  const styles = useDocumentStore((s) => s.textStyles);
  const applyTextStyle = useDocumentStore((s) => s.applyTextStyle);
  const createTextStyle = useDocumentStore((s) => s.createTextStyle);
  const redefineTextStyle = useDocumentStore((s) => s.redefineTextStyle);
  const renameTextStyle = useDocumentStore((s) => s.renameTextStyle);
  const deleteTextStyle = useDocumentStore((s) => s.deleteTextStyle);
  const [naming, setNaming] = useState<{ mode: 'create' | 'rename'; draft: string } | null>(null);

  const single = elements.length === 1 ? elements[0] : null;
  const locked = elements.every((el) => el.locked);
  const ids = new Set(elements.map((el) => el.styleId ?? ''));
  const current = ids.size === 1 ? styles.find((s) => s.id === elements[0].styleId) : undefined;
  const overridden = !!single && !!current && hasStyleOverrides(single, current);

  const commitName = () => {
    if (naming?.mode === 'create' && single) createTextStyle(naming.draft, single.id);
    if (naming?.mode === 'rename' && current) renameTextStyle(current.id, naming.draft);
    setNaming(null);
  };

  return (
    <div>
      <label className="text-[9px] text-slate-500 block mb-0.5">文字スタイル</label>
      {naming ? (
        <div className="flex gap-1">
          <input
            autoFocus
            value={naming.draft}
            aria-label="スタイル名"
            placeholder="スタイル名"
            onChange={(e) => setNaming({ ...naming, draft: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) commitName();
              if (e.key === 'Escape') setNaming(null);
            }}
            className="flex-1 min-w-0 bg-slate-800 border border-indigo-500 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none"
          />
          <button
            onClick={commitName}
            disabled={!naming.draft.trim()}
            className="px-2 rounded bg-indigo-600 hover:bg-indigo-500 text-[11px] font-semibold text-white cursor-pointer disabled:opacity-40"
          >
            決定
          </button>
        </div>
      ) : (
        <div className="flex gap-1">
          <select
            value={current?.id ?? (ids.size > 1 ? 'mixed' : '')}
            disabled={locked}
            aria-label="文字スタイル"
            onChange={(e) =>
              applyTextStyle(
                e.target.value || null,
                elements.map((el) => el.id),
              )
            }
            className="flex-1 min-w-0 bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
          >
            {ids.size > 1 && (
              <option value="mixed" disabled>
                （複数のスタイル）
              </option>
            )}
            <option value="">なし</option>
            {styles.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {overridden && s.id === current?.id ? '（変更あり）' : ''}
              </option>
            ))}
          </select>
          {single && (
            <>
              <button
                className={iconButton}
                disabled={!overridden}
                onClick={() => current && redefineTextStyle(current.id, single.id)}
                title="この要素の書式でスタイルを更新し、同じスタイルの要素すべてに反映"
              >
                <RefreshCw size={12} />
              </button>
              <button
                className={iconButton}
                disabled={locked}
                onClick={() => setNaming({ mode: 'create', draft: '' })}
                title="この要素の書式から新しいスタイルを作成"
              >
                <Plus size={12} />
              </button>
              <button
                className={iconButton}
                disabled={!current}
                onClick={() => current && setNaming({ mode: 'rename', draft: current.name })}
                title="スタイル名を変更"
              >
                <Pencil size={12} />
              </button>
              <button
                className={iconButton}
                disabled={!current}
                onClick={() => current && deleteTextStyle(current.id)}
                title="スタイルを削除（要素の見た目は変わりません）"
              >
                <Trash2 size={12} />
              </button>
            </>
          )}
        </div>
      )}
      {overridden && (
        <button
          onClick={() => applyTextStyle(current!.id, [single!.id])}
          disabled={locked}
          className="mt-1 text-[10px] text-amber-400 hover:underline cursor-pointer disabled:opacity-40"
        >
          書式がスタイルと違います。スタイルに戻す
        </button>
      )}
    </div>
  );
};
