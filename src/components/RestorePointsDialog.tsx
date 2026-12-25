import React, { useCallback, useEffect, useRef, useState } from 'react';
import { History, RotateCcw, Trash2, X } from 'lucide-react';
import { deleteRestorePoint, listRestorePoints, RestorePointInfo } from '../utils/restorePoints';

interface RestorePointsDialogProps {
  onRestore: (id: string) => Promise<void>;
  onSaveNow: () => Promise<void>;
  onClose: () => void;
}

export const RestorePointsDialog: React.FC<RestorePointsDialogProps> = ({
  onRestore,
  onSaveNow,
  onClose,
}) => {
  const [points, setPoints] = useState<RestorePointInfo[] | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const refresh = useCallback(() => {
    listRestorePoints()
      .then(setPoints)
      .catch((err) => {
        console.error('Failed to list restore points:', err);
        setPoints([]);
      });
  }, []);
  useEffect(() => {
    refresh();
    closeRef.current?.focus();
  }, [refresh]);

  return (
    <div
      className="fixed inset-0 z-[500] bg-black/60 flex items-center justify-center p-6 dtp-no-print"
      onMouseDown={(e) => e.button === 0 && e.target === e.currentTarget && onClose()}
      onKeyDown={(e) => {
        // The editor's shortcuts must not reach the document behind this.
        e.stopPropagation();
        if (e.key === 'Escape') onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="版の履歴"
        className="w-full max-w-lg max-h-[80vh] flex flex-col bg-slate-900 border border-slate-700 rounded-xl shadow-2xl text-slate-200"
      >
        <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-800">
          <History size={16} className="text-indigo-400" />
          <h2 className="text-sm font-bold flex-1">版の履歴</h2>
          <button
            onClick={() => void onSaveNow().then(refresh)}
            className="px-2.5 py-1 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 rounded cursor-pointer"
          >
            今の状態を残す
          </button>
          <button
            ref={closeRef}
            onClick={onClose}
            aria-label="閉じる"
            className="p-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
        <p className="px-4 pt-3 text-[11px] text-slate-400 leading-relaxed">
          テンプレートの適用や消去の直前、起動時、作業中の10分ごとに自動で残ります（最新20件）。
          復元すると、今の状態も履歴に残してから置き換えます。
        </p>
        <ul className="overflow-y-auto p-3 space-y-1.5">
          {points?.length === 0 && (
            <li className="text-xs text-slate-500 text-center py-8">まだ履歴がありません</li>
          )}
          {points?.map((p) => (
            <li
              key={p.id}
              className="flex items-center gap-3 bg-slate-950/50 border border-slate-800 rounded-lg px-3 py-2"
            >
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold truncate">{p.projectName}</div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {new Date(p.createdAt).toLocaleString('ja-JP')} ・ {p.reason} ・ {p.pageCount}
                  ページ / {p.elementCount}要素
                </div>
              </div>
              <button
                onClick={() => void onRestore(p.id)}
                className="flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 rounded cursor-pointer whitespace-nowrap"
              >
                <RotateCcw size={11} /> 復元
              </button>
              <button
                onClick={() => void deleteRestorePoint(p.id).then(refresh)}
                aria-label={`${p.projectName} の履歴を削除`}
                className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
              >
                <Trash2 size={13} />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};
