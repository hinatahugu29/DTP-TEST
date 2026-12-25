import React, { useMemo } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, FilePlus2, Link2, Scissors, Unlink } from 'lucide-react';
import { useThreadSlices } from '../../hooks/useThreadSlices';
import { useDocumentStore } from '../../store/useDocumentStore';
import { DTPElement, Page } from '../../types';
import { sliceKey } from '../../utils/threadLayout';
import { getThreadOf } from '../../utils/threads';

interface ThreadSectionProps {
  element: DTPElement;
  elements: DTPElement[];
  pages: Page[];
}

const BUTTON =
  'flex items-center justify-center gap-1.5 px-2 py-1.5 text-[11px] rounded border bg-slate-800 border-slate-700/60 text-slate-300 hover:text-white hover:bg-slate-700 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';

/** Linking a text element to further frames its text continues in. */
export const ThreadSection: React.FC<ThreadSectionProps> = ({ element, elements, pages }) => {
  const linkingFromId = useDocumentStore((s) => s.linkingFromId);
  const setLinkingFromId = useDocumentStore((s) => s.setLinkingFromId);
  const continueOnNextPage = useDocumentStore((s) => s.continueOnNextPage);
  const cutThread = useDocumentStore((s) => s.cutThread);
  const detachTextFrame = useDocumentStore((s) => s.detachTextFrame);
  const setSelectedElementIds = useDocumentStore((s) => s.setSelectedElementIds);
  const setActivePageId = useDocumentStore((s) => s.setActivePageId);

  const thread = useMemo(() => getThreadOf(elements, element.id), [elements, element.id]);
  const [slices] = useThreadSlices(elements, pages);
  const index = thread.findIndex((el) => el.id === element.id);
  const isLinked = thread.length > 1;
  const isLast = index === thread.length - 1;
  const overflow = thread.reduce(
    (sum, el) => sum + (slices.get(sliceKey(el.pageId, el.id))?.overflow ?? 0),
    0,
  );
  const isMaster = !!pages.find((p) => p.id === element.pageId)?.isMaster;
  const isLinking = linkingFromId === element.id;

  const goTo = (target: DTPElement | undefined) => {
    if (!target) return;
    setActivePageId(target.pageId);
    setSelectedElementIds([target.id]);
  };

  return (
    <div className="space-y-2 border-t border-slate-800/80 pt-4">
      <div className="flex items-center justify-between">
        <span className="text-[10px] uppercase font-bold text-slate-500">テキストの連結</span>
        {isLinked && (
          <div className="flex items-center gap-1 text-[11px] text-slate-300 font-mono">
            <button
              onClick={() => goTo(thread[index - 1])}
              disabled={index === 0}
              aria-label="前の枠へ"
              title="前の枠へ"
              className="p-0.5 rounded hover:bg-slate-700 cursor-pointer disabled:opacity-30 disabled:cursor-default"
            >
              <ChevronLeft size={13} />
            </button>
            <span>
              {index + 1} / {thread.length} 枠目
            </span>
            <button
              onClick={() => goTo(thread[index + 1])}
              disabled={isLast}
              aria-label="次の枠へ"
              title="次の枠へ"
              className="p-0.5 rounded hover:bg-slate-700 cursor-pointer disabled:opacity-30 disabled:cursor-default"
            >
              <ChevronRight size={13} />
            </button>
          </div>
        )}
      </div>

      {overflow > 0 && (
        <p className="flex gap-1.5 text-[10px] text-amber-400 leading-snug" role="status">
          <AlertTriangle size={12} className="shrink-0 mt-px" />
          最後の枠に{overflow}文字が入りきっていません。枠を広げるか、続きの枠をつないでください。
        </p>
      )}

      {isLast && (
        <div className="grid grid-cols-2 gap-1.5">
          <button
            onClick={() => setLinkingFromId(isLinking ? null : element.id)}
            disabled={element.locked}
            aria-pressed={isLinking}
            className={`${BUTTON} ${isLinking ? '!bg-indigo-600/20 !border-indigo-500 !text-indigo-300' : ''}`}
            title="続きを流し込む枠を、キャンバス上で選びます"
          >
            <Link2 size={12} />
            {isLinking ? '選択を中止' : '続きの枠を選ぶ'}
          </button>
          <button
            onClick={() => continueOnNextPage(element.id)}
            disabled={element.locked || isMaster}
            className={BUTTON}
            title="次のページの同じ位置に続きの枠を作ります（なければページも追加）"
          >
            <FilePlus2 size={12} />
            次ページに続ける
          </button>
        </div>
      )}

      {isLinked && (
        <div className="grid grid-cols-2 gap-1.5">
          <button
            onClick={() => cutThread(element.id)}
            disabled={element.locked || isLast}
            className={BUTTON}
            title="この枠で文章を終わらせます。文章はすべて前側の枠に残ります"
          >
            <Scissors size={12} />
            ここで切る
          </button>
          <button
            onClick={() => detachTextFrame(element.id)}
            disabled={element.locked}
            className={BUTTON}
            title="この枠だけを空の枠として外します。文章は残りの枠に流れます"
          >
            <Unlink size={12} />
            この枠を外す
          </button>
        </div>
      )}

      {isLinked && (
        <p className="text-[9px] text-slate-500 leading-tight">
          文章と文字の書式は、連結した枠すべてで共通です。
        </p>
      )}
    </div>
  );
};
