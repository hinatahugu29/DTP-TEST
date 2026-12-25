import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Columns2, ExternalLink, GripHorizontal, Maximize2, Minimize2, X } from 'lucide-react';
import { DTPElement } from '../../types';
import { MarkdownToolbar } from '../MarkdownToolbar';
import { ElementContent } from '../ElementContent';
import { EditResult, insertRowBelow, moveToAdjacentCell } from '../../utils/markdownTable';
import { ignoreLinks, LEFT_HELD } from '../../utils/mouse';
import { VariableInsertBar } from './VariableInsertBar';
import { useDocumentStore } from '../../store/useDocumentStore';

interface FloatingContentEditorProps {
  element: DTPElement;
  onUpdate: (updates: Partial<DTPElement>) => void;
  onClose: () => void;
  /** Offered as a button when the editor can move to a window of its own. */
  onDetach?: () => void;
  /** The window to fill, instead of floating inside the app. */
  ownWindow?: Window;
}

/** The types whose content can be edited, and what their editors are called. */
export const EDITOR_TITLES: Record<string, string> = {
  text: 'テキスト編集',
  markdown: 'Markdown エディタ',
  latex: 'LaTeX 数式エディタ',
  typst: 'Typst 組版エディタ',
  html: 'カスタム HTML エディタ',
  mermaid: 'Mermaid 図エディタ',
};

const PLACEHOLDERS: Record<string, string> = {
  latex: 'e.g. \\int e^{-x^2} dx = \\sqrt{\\pi}',
  typst: '= 見出し\n$ sum_(k=1)^n k = n(n+1)/2 $',
  markdown: '### 見出し\n- 箇条書き\n**太字** `コード`...',
  html: '<div>\n  <h3>Title</h3>\n</div>',
  mermaid: 'graph TD\n  A[開始] --> B(処理)',
  text: '文章を入力してください...',
};

export const FloatingContentEditor: React.FC<FloatingContentEditorProps> = ({
  element,
  onUpdate,
  onClose,
  onDetach,
  ownWindow,
}) => {
  const pages = useDocumentStore((s) => s.pages);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pendingSelectionRef = useRef<{ start: number; end: number } | null>(null);

  const [isMaximized, setIsMaximized] = useState(false);
  const [showSplitPreview, setShowSplitPreview] = useState(
    element.type === 'markdown' ||
      element.type === 'latex' ||
      element.type === 'typst' ||
      element.type === 'html' ||
      element.type === 'mermaid',
  );

  // Floating window geometry (centered initially)
  const [rect, setRect] = useState(() => {
    const w = Math.min(860, Math.max(540, window.innerWidth - 160));
    const h = Math.min(580, Math.max(380, window.innerHeight - 160));
    return {
      x: Math.max(24, Math.round((window.innerWidth - w) / 2)),
      y: Math.max(24, Math.round((window.innerHeight - h) / 2)),
      w,
      h,
    };
  });

  const dragStateRef = useRef<{
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    origRect: { x: number; y: number; w: number; h: number };
  } | null>(null);

  // Focus textarea on open
  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  // Close on Escape (only if not prevented)
  useEffect(() => {
    const target = ownWindow ?? window;
    const onKeyDown = (e: KeyboardEvent) => {
      // While converting Japanese text, Escape only cancels the conversion.
      if (e.key === 'Escape' && !e.isComposing) {
        e.stopPropagation();
        onClose();
      }
      // Printing and reloading are the app's business, not this window's.
      const key = e.key.toLowerCase();
      if (ownWindow && (key === 'f5' || ((e.ctrlKey || e.metaKey) && (key === 'p' || key === 'r')))) {
        e.preventDefault();
      }
    };
    target.addEventListener('keydown', onKeyDown);
    return () => target.removeEventListener('keydown', onKeyDown);
  }, [onClose, ownWindow]);

  // Global mouse move/up for dragging & resizing the floating window
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      const ds = dragStateRef.current;
      if (!ds) return;
      if (!(e.buttons & LEFT_HELD)) {
        dragStateRef.current = null;
        return;
      }
      const dx = e.clientX - ds.startX;
      const dy = e.clientY - ds.startY;
      if (ds.mode === 'move') {
        const nextX = Math.max(0, Math.min(window.innerWidth - 180, ds.origRect.x + dx));
        const nextY = Math.max(0, Math.min(window.innerHeight - 80, ds.origRect.y + dy));
        setRect((prev) => ({ ...prev, x: nextX, y: nextY }));
      } else {
        const nextW = Math.max(420, Math.min(window.innerWidth - ds.origRect.x - 12, ds.origRect.w + dx));
        const nextH = Math.max(280, Math.min(window.innerHeight - ds.origRect.y - 12, ds.origRect.h + dy));
        setRect((prev) => ({ ...prev, w: nextW, h: nextH }));
      }
    };
    const onMouseUp = () => {
      dragStateRef.current = null;
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  useLayoutEffect(() => {
    const sel = pendingSelectionRef.current;
    if (!sel) return;
    pendingSelectionRef.current = null;
    const ta = textareaRef.current;
    if (!ta) return;
    ta.focus();
    ta.setSelectionRange(sel.start, sel.end);
  });

  const applyMarkdownEdit = (text: string, start: number, end: number) => {
    const ta = textareaRef.current;
    if (ta && ta.value === text) {
      ta.focus();
      ta.setSelectionRange(start, end);
      return;
    }
    pendingSelectionRef.current = { start, end };
    onUpdate({ text });
  };

  const handleMarkdownKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const ta = e.currentTarget;
    if (ta.selectionStart !== ta.selectionEnd && e.key === 'Enter') return;
    let result: EditResult | null = null;
    if (e.key === 'Tab') {
      result = moveToAdjacentCell(ta.value, ta.selectionStart, e.shiftKey ? -1 : 1);
    } else if (e.key === 'Enter' && !e.shiftKey) {
      result = insertRowBelow(ta.value, ta.selectionStart);
    }
    if (!result) return;
    e.preventDefault();
    applyMarkdownEdit(result.text, result.start, result.end);
  };

  const insertVariableToken = (token: string) => {
    const ta = textareaRef.current;
    const currentText = element.text || '';
    if (!ta) {
      onUpdate({ text: currentText + token });
      return;
    }
    const start = ta.selectionStart ?? currentText.length;
    const end = ta.selectionEnd ?? currentText.length;
    const nextText = currentText.slice(0, start) + token + currentText.slice(end);
    const caret = start + token.length;
    pendingSelectionRef.current = { start: caret, end: caret };
    onUpdate({ text: nextText });
  };

  const normalPages = pages.filter((p) => !p.isMaster);
  const pageIdx = Math.max(
    1,
    normalPages.findIndex((p) => p.id === element.pageId) + 1,
  );
  const pageObj = pages.find((p) => p.id === element.pageId);
  const textValue = element.text || '';
  const lineCount = textValue ? textValue.split('\n').length : 1;

  const isFixed = isMaximized || ownWindow !== undefined;
  const windowStyle: React.CSSProperties = ownWindow
    ? { height: '100vh' }
    : isMaximized
    ? {
        position: 'fixed',
        inset: '20px',
        zIndex: 9000,
      }
    : {
        position: 'fixed',
        left: `${rect.x}px`,
        top: `${rect.y}px`,
        width: `${rect.w}px`,
        height: `${rect.h}px`,
        zIndex: 9000,
      };

  return createPortal(
    <div
      style={windowStyle}
      className={`dtp-no-print flex flex-col bg-slate-900 overflow-hidden text-slate-200 ${
        ownWindow ? '' : 'border border-indigo-500/50 rounded-xl shadow-2xl shadow-black/70'
      }`}
    >
      {/* Draggable Title Bar */}
      <div
        onMouseDown={(e) => {
          if (e.button !== 0 || isFixed) return;
          if ((e.target as HTMLElement).closest('button')) return;
          dragStateRef.current = {
            mode: 'move',
            startX: e.clientX,
            startY: e.clientY,
            origRect: { ...rect },
          };
        }}
        className={`flex items-center justify-between px-3 py-2 bg-slate-950 border-b border-slate-800 select-none ${
          isFixed ? '' : 'cursor-move'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {!ownWindow && <GripHorizontal size={14} className="text-slate-500 shrink-0" />}
          <span className="text-xs font-bold text-slate-100 truncate font-display">
            {EDITOR_TITLES[element.type] || 'コンテンツ編集'}
          </span>
          <span className="text-[10px] px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded font-mono text-indigo-300 uppercase">
            {element.type}
          </span>
          <span className="text-[10px] font-mono text-slate-500 hidden sm:inline">
            {textValue.length}文字 / {lineCount}行
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowSplitPreview((v) => !v)}
            className={`flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold transition cursor-pointer border ${
              showSplitPreview
                ? 'bg-indigo-600/25 border-indigo-500/60 text-indigo-200'
                : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
            title="右側にライブプレビューを並べて表示"
          >
            <Columns2 size={12} />
            <span>プレビュー</span>
          </button>
          {onDetach && (
            <button
              type="button"
              onClick={onDetach}
              className="flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold transition cursor-pointer border bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200"
              title="アプリの外にも置ける別ウィンドウで開く"
            >
              <ExternalLink size={12} />
              <span>別ウィンドウ</span>
            </button>
          )}
          {/* A window of its own has the system's buttons for these. */}
          {!ownWindow && (<>
          <button
            type="button"
            onClick={() => setIsMaximized((v) => !v)}
            className="p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition cursor-pointer"
            title={isMaximized ? '元のサイズに戻す' : '最大化'}
          >
            {isMaximized ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-slate-400 hover:text-rose-300 hover:bg-rose-950/40 transition cursor-pointer"
            title="閉じる (Esc)"
          >
            <X size={14} />
          </button>
          </>)}
        </div>
      </div>

      {/* Toolbars (Markdown + Variables) */}
      <div className="px-3 py-2 bg-slate-900/95 border-b border-slate-800/80 space-y-2 shrink-0">
        {element.type === 'markdown' && (
          <MarkdownToolbar
            value={textValue}
            textareaRef={textareaRef}
            disabled={element.locked}
            onApply={applyMarkdownEdit}
          />
        )}
        {!element.locked && (
          <VariableInsertBar disabled={element.locked} onInsert={insertVariableToken} />
        )}
      </div>

      {/* Main Editor + Optional Live Preview */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div className={`flex flex-col min-h-0 ${showSplitPreview ? 'w-1/2 border-r border-slate-800' : 'w-full'}`}>
          <textarea
            ref={textareaRef}
            value={textValue}
            disabled={element.locked}
            onChange={(e) => onUpdate({ text: e.target.value })}
            onKeyDown={element.type === 'markdown' ? handleMarkdownKeyDown : undefined}
            className="flex-1 w-full bg-slate-950 text-slate-100 p-3 text-sm font-mono leading-relaxed outline-none resize-none"
            placeholder={PLACEHOLDERS[element.type] || '入力してください...'}
          />
          {element.type === 'markdown' && !element.locked && (
            <div className="px-3 py-1 bg-slate-950/90 border-t border-slate-800/80 text-[10px] text-slate-500">
              表の中では Tab / Shift+Tab でセル移動、Enter で行追加（空行で Enter は表を抜けます）
            </div>
          )}
        </div>

        {showSplitPreview && (
          <div className="w-1/2 flex flex-col min-h-0 bg-slate-800/40">
            <div className="px-3 py-1 bg-slate-900/80 border-b border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              ライブプレビュー (変数展開込み)
            </div>
            <div
              className="flex-1 overflow-auto p-4"
              onClickCapture={ignoreLinks}
              onAuxClickCapture={ignoreLinks}
            >
              <div
                className="w-full min-h-[160px] rounded border border-slate-700/60 shadow-inner"
                style={{
                  backgroundColor:
                    element.backgroundColor && element.backgroundColor !== 'transparent'
                      ? element.backgroundColor
                      : pageObj?.backgroundColor || '#ffffff',
                }}
              >
                <ElementContent
                  element={element}
                  pageIndex={pageIdx}
                  totalPages={Math.max(1, normalPages.length)}
                  pageName={pageObj?.name}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom-right resize handle */}
      {!isFixed && (
        <div
          onMouseDown={(e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            dragStateRef.current = {
              mode: 'resize',
              startX: e.clientX,
              startY: e.clientY,
              origRect: { ...rect },
            };
          }}
          className="absolute right-0 bottom-0 w-4 h-4 cursor-nwse-resize flex items-end justify-end p-0.5 text-slate-500 hover:text-indigo-400"
          title="ドラッグしてサイズ変更"
        >
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
            <path d="M9 1L1 9M9 5L5 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </div>
      )}
    </div>,
    (ownWindow ?? window).document.body,
  );
};
