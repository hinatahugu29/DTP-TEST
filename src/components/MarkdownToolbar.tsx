import React, { useState } from 'react';
import { Bold, Italic, Code, Link2, List, Heading, Table, AlignJustify } from 'lucide-react';
import { createTableSnippet, formatMarkdownTables } from '../utils/markdownTable';

interface MarkdownToolbarProps {
  value: string;
  /** The textarea being edited — used to read the live caret / selection. */
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  disabled?: boolean;
  /** Applies new text and restores the given selection on the textarea. */
  onApply: (text: string, start: number, end: number) => void;
}

const MAX_ROWS = 6;
const MAX_COLS = 6;

const btn =
  'p-1.5 rounded text-slate-300 bg-slate-800 hover:bg-slate-700 hover:text-indigo-300 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';

/**
 * Compact insert helpers shown above the Markdown textarea. Everything acts on
 * the current selection, which the parent hands over via `getSelection`.
 */
export const MarkdownToolbar: React.FC<MarkdownToolbarProps> = ({
  value,
  textareaRef,
  disabled,
  onApply,
}) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [hover, setHover] = useState<{ r: number; c: number }>({ r: 0, c: 0 });

  // Read the caret off the textarea rather than mirroring it in state. The
  // selection survives the focus loss caused by clicking a toolbar button, so
  // it still points at where the user was typing.
  const selectionOf = (): { start: number; end: number } => {
    const ta = textareaRef.current;
    if (!ta) return { start: value.length, end: value.length };
    return { start: ta.selectionStart, end: ta.selectionEnd };
  };

  /** Wrap the selection in `before`/`after`, or insert a placeholder. */
  const wrap = (before: string, after: string, placeholder: string) => {
    const { start, end } = selectionOf();
    const selected = value.slice(start, end) || placeholder;
    const next = value.slice(0, start) + before + selected + after + value.slice(end);
    onApply(next, start + before.length, start + before.length + selected.length);
  };

  /** Prefix every selected line (or the current one) with `prefix`. */
  const prefixLines = (prefix: string) => {
    const { start, end } = selectionOf();
    const from = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const nl = value.indexOf('\n', end);
    const to = nl === -1 ? value.length : nl;
    const block = value
      .slice(from, to)
      .split('\n')
      .map((l) => (l.startsWith(prefix) ? l : prefix + l))
      .join('\n');
    const next = value.slice(0, from) + block + value.slice(to);
    onApply(next, from, from + block.length);
  };

  const insertTable = (rows: number, cols: number) => {
    const { start, end } = selectionOf();
    const snippet = createTableSnippet(rows, cols);
    // Tables need to start on their own line, and be followed by a blank one.
    const before = value.slice(0, start);
    const lead = before === '' || before.endsWith('\n') ? '' : '\n';
    const after = value.slice(end);
    const trail = after.startsWith('\n') ? '\n' : '\n\n';
    const next = before + lead + snippet + trail + after;
    // Select the first header cell so it can be overtyped straight away.
    const firstCell = before.length + lead.length + 2;
    onApply(next, firstCell, firstCell + '見出し1'.length);
    setPickerOpen(false);
  };

  const formatTables = () => {
    const next = formatMarkdownTables(value);
    if (next === value) return;
    const { start } = selectionOf();
    const caret = Math.min(start, next.length);
    onApply(next, caret, caret);
  };

  return (
    <div className="relative flex flex-wrap items-center gap-1">
      <button type="button" className={btn} disabled={disabled} title="見出し (## )" onClick={() => prefixLines('## ')}>
        <Heading size={12} />
      </button>
      <button type="button" className={btn} disabled={disabled} title="太字 (**)" onClick={() => wrap('**', '**', '太字')}>
        <Bold size={12} />
      </button>
      <button type="button" className={btn} disabled={disabled} title="斜体 (*)" onClick={() => wrap('*', '*', '斜体')}>
        <Italic size={12} />
      </button>
      <button type="button" className={btn} disabled={disabled} title="インラインコード (`)" onClick={() => wrap('`', '`', 'code')}>
        <Code size={12} />
      </button>
      <button type="button" className={btn} disabled={disabled} title="リンク" onClick={() => wrap('[', '](https://)', 'リンク')}>
        <Link2 size={12} />
      </button>
      <button type="button" className={btn} disabled={disabled} title="箇条書き (- )" onClick={() => prefixLines('- ')}>
        <List size={12} />
      </button>

      <span className="w-px h-4 bg-slate-700 mx-0.5" />

      <button
        type="button"
        className={btn}
        disabled={disabled}
        title="表を挿入"
        onClick={() => setPickerOpen((o) => !o)}
      >
        <Table size={12} />
      </button>
      <button
        type="button"
        className={btn}
        disabled={disabled}
        title="表の桁を揃える"
        onClick={formatTables}
      >
        <AlignJustify size={12} />
      </button>

      {pickerOpen && !disabled && (
        <>
          {/* Click-away layer so the picker closes like a real popover. */}
          <div className="fixed inset-0 z-40" onClick={() => setPickerOpen(false)} />
          <div className="absolute z-50 top-8 left-0 bg-slate-900 border border-slate-700 rounded p-2 shadow-xl">
            <div className="text-[9px] text-slate-400 mb-1.5 text-center">
              {hover.r > 0 ? `${hover.r} 行 × ${hover.c} 列` : 'サイズを選択'}
            </div>
            <div
              className="grid gap-0.5"
              style={{ gridTemplateColumns: `repeat(${MAX_COLS}, 14px)` }}
              onMouseLeave={() => setHover({ r: 0, c: 0 })}
            >
              {Array.from({ length: MAX_ROWS * MAX_COLS }, (_, i) => {
                const r = Math.floor(i / MAX_COLS) + 1;
                const c = (i % MAX_COLS) + 1;
                const active = r <= hover.r && c <= hover.c;
                return (
                  <button
                    key={i}
                    type="button"
                    onMouseEnter={() => setHover({ r, c })}
                    onClick={() => insertTable(r, c)}
                    className={`h-3.5 w-3.5 rounded-[2px] border cursor-pointer ${
                      active ? 'bg-indigo-500 border-indigo-400' : 'bg-slate-800 border-slate-700'
                    }`}
                  />
                );
              })}
            </div>
            <div className="text-[9px] text-slate-500 mt-1.5 leading-tight">
              行数はヘッダを除いた数です
            </div>
          </div>
        </>
      )}
    </div>
  );
};
