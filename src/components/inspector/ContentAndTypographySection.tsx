import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  Link,
  Maximize2,
  Upload,
} from 'lucide-react';
import { useDocumentStore } from '../../store/useDocumentStore';
import { DTPElement } from '../../types';
import { MarkdownToolbar } from '../MarkdownToolbar';
import { EditResult, insertRowBelow, moveToAdjacentCell } from '../../utils/markdownTable';
import { ColorSwatches } from './ColorSwatches';
import { VariableInsertBar } from './VariableInsertBar';
import { openDetachedEditor } from '../DetachedContentEditor';
import { FloatingContentEditor } from './FloatingContentEditor';
import { TextStyleBar } from './TextStyleBar';
import { DEFAULT_WRAP_GAP } from '../../utils/textWrap';

interface ContentAndTypographySectionProps {
  element: DTPElement;
  onUpdate: (updates: Partial<DTPElement>) => void;
  colorSwatches: string[];
  onAddSwatch?: (color: string) => void;
}

const FONT_OPTIONS = [
  { value: 'sans-serif', label: 'Inter (Sans)' },
  { value: 'display', label: 'Space Grotesk' },
  { value: 'serif', label: 'Playfair Display' },
  { value: 'mono', label: 'JetBrains Mono' },
  { value: '"Yu Gothic", "YuGothic", sans-serif', label: '游ゴシック (Yu Gothic)' },
  { value: '"Yu Mincho", "YuMincho", serif', label: '游明朝 (Yu Mincho)' },
  { value: '"Meiryo", "メイリオ", sans-serif', label: 'メイリオ (Meiryo)' },
  { value: '"Hiragino Kaku Gothic ProN", sans-serif', label: 'ヒラギノ角ゴ (Hiragino)' },
  { value: '"MS Gothic", "ＭＳ ゴシック", sans-serif', label: 'MS ゴシック (MS Gothic)' },
  { value: '"MS Mincho", "ＭＳ 明朝", serif', label: 'MS 明朝 (MS Mincho)' },
];

const TYPST_PRESETS = [
  {
    label: '📐 数式・定理枠',
    code: '#rect(fill: rgb("#f8fafc"), stroke: 0.75pt + rgb("#cbd5e1"), radius: 4pt, inset: 8pt)[\n  *定理 (ガウス積分)*\n  $ integral_(-infinity)^infinity e^(-x^2) dif x = sqrt(pi) $\n]',
  },
  {
    label: '📊 高機能テーブル',
    code: '#table(\n  columns: (auto, 1fr, auto),\n  inset: 6pt,\n  stroke: 0.5pt + luma(180),\n  fill: (_, y) => if y == 0 { rgb("#e2e8f0") },\n  [*No*], [*項目*], [*値*],\n  [1], [ドキュメント], [{{projectName}}],\n  [2], [日付], [{{dateJP}}],\n)',
  },
  {
    label: '📰 2段組レイアウト',
    code: '#columns(2, gutter: 12pt)[\n  = セクション見出し\n  Typst のネイティブ段組エンジンにより、日本語本文も美しく自動折り返しされます。\n  #colbreak()\n  == 右カラム\n  - 箇条書き項目 A\n  - 箇条書き項目 B\n]',
  },
  {
    label: '🏷️ 注意・コールアウト',
    code: '#block(fill: rgb("#eff6ff"), stroke: (left: 3pt + rgb("#3b82f6")), inset: 8pt, width: 100%)[\n  *ポイント*\n\n  変数はそのまま `{{page}}` / `{{pages}}` やカスタム変数と組み合わせて使えます。\n]',
  },
];

const MERMAID_PRESETS = [
  {
    label: '📁 フローチャート',
    code: 'graph TD\n  A[開始] --> B(処理)\n  B --> C{条件}\n  C -->|Yes| D[結果1]\n  C -->|No| E[結果2]',
  },
  {
    label: '💬 シーケンス図',
    code: 'sequenceDiagram\n  Alice->>John: Hello John, how are you?\n  John-->>Alice: Great!\n  Alice-)John: See you!',
  },
  {
    label: '📐 クラス図',
    code: 'classDiagram\n  Animal <|-- Duck\n  Animal <|-- Fish\n  Animal : +int age\n  Animal : +isMammal()\n  class Duck{\n    +String hairColor\n    +swim()\n  }',
  },
  {
    label: '📅 ガントチャート',
    code: 'gantt\n  title A Gantt Diagram\n  dateFormat YYYY-MM-DD\n  section Section\n  A task :a1, 2014-01-01, 30d\n  Another task :after a1, 20d',
  },
  {
    label: '🔄 状態遷移図 (State)',
    code: 'stateDiagram-v2\n  [*] --> Still\n  Still --> [*]\n  Still --> Moving\n  Moving --> Still\n  Moving --> Crash\n  Crash --> [*]',
    fullWidth: true,
  },
];

export const ContentAndTypographySection: React.FC<ContentAndTypographySectionProps> = ({
  element,
  onUpdate,
  colorSwatches,
  onAddSwatch,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const contentTextareaRef = useRef<HTMLTextAreaElement>(null);
  const pendingSelectionRef = useRef<{ start: number; end: number } | null>(null);
  const [floatingEditorOpen, setFloatingEditorOpen] = useState(false);

  // Double-clicking an element on the canvas asks for its editor.
  const contentEditRequest = useDocumentStore((s) => s.contentEditRequest);
  const setContentEditRequest = useDocumentStore((s) => s.setContentEditRequest);
  useEffect(() => {
    if (contentEditRequest !== element.id) return;
    // An editor in its own window is already out there: use that one.
    if (useDocumentStore.getState().detachedEditorId !== null) openDetachedEditor(element.id);
    else setFloatingEditorOpen(true);
    setContentEditRequest(null);
  }, [contentEditRequest, element.id, setContentEditRequest]);

  useLayoutEffect(() => {
    const sel = pendingSelectionRef.current;
    if (!sel) return;
    pendingSelectionRef.current = null;
    const ta = contentTextareaRef.current;
    if (!ta) return;
    ta.focus();
    ta.setSelectionRange(sel.start, sel.end);
  });

  const applyMarkdownEdit = (text: string, start: number, end: number) => {
    const ta = contentTextareaRef.current;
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
    const ta = contentTextareaRef.current;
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

  const readImageFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result && typeof event.target.result === 'string') {
        onUpdate({ imageUrl: event.target.result });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <>
      {/* CONTENT EDITING */}
      {element.type !== 'shape' && element.type !== 'image' && (
        <div className="space-y-1.5 border-t border-slate-800/80 pt-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] uppercase font-bold text-slate-500">
              {element.type === 'latex'
                ? '数式コード (LaTeX Code)'
                : element.type === 'typst'
                  ? 'Typst 組版コード'
                  : element.type === 'markdown'
                    ? 'Markdown入力'
                    : element.type === 'html'
                      ? 'カスタムHTML'
                      : element.type === 'mermaid'
                        ? 'Mermaidダイヤグラム記述'
                        : 'テキスト内容'}
            </span>
            <button
              type="button"
              onClick={() => setContentEditRequest(element.id)}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800 hover:bg-indigo-600/30 border border-slate-700 hover:border-indigo-500/60 text-[10px] text-indigo-300 font-medium transition cursor-pointer"
              title="大きな画面で編集する（ライブプレビュー対応、別ウィンドウにもできます）"
            >
              <Maximize2 size={10} />
              <span>大きな画面で編集</span>
            </button>
          </div>
          {floatingEditorOpen && (
            <FloatingContentEditor
              element={element}
              onUpdate={onUpdate}
              onClose={() => setFloatingEditorOpen(false)}
              onDetach={() => {
                if (openDetachedEditor(element.id)) setFloatingEditorOpen(false);
              }}
            />
          )}
          {element.type === 'markdown' && (
            <MarkdownToolbar
              value={element.text || ''}
              textareaRef={contentTextareaRef}
              disabled={element.locked}
              onApply={(text, start, end) => applyMarkdownEdit(text, start, end)}
            />
          )}
          {!element.locked && (
            <VariableInsertBar disabled={element.locked} onInsert={insertVariableToken} />
          )}
          <textarea
            ref={contentTextareaRef}
            value={element.text || ''}
            disabled={element.locked}
            onChange={(e) => onUpdate({ text: e.target.value })}
            onKeyDown={element.type === 'markdown' ? handleMarkdownKeyDown : undefined}
            rows={
              element.type === 'html' ||
              element.type === 'markdown' ||
              element.type === 'mermaid' ||
              element.type === 'typst'
                ? 6
                : 4
            }
            className="w-full bg-slate-950 text-slate-200 border border-slate-800/80 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/50 rounded p-2 text-xs font-mono outline-none resize-y"
            placeholder={
              element.type === 'latex'
                ? 'e.g. \\int e^{-x^2} dx = \\sqrt{\\pi}'
                : element.type === 'typst'
                  ? '= 見出し\n$ sum_(k=1)^n k = n(n+1)/2 $'
                  : element.type === 'markdown'
                  ? '### 見出し\n- 箇条書き\n**太字** `コード`...'
                  : element.type === 'html'
                    ? '<div>\n  <h3>Title</h3>\n</div>'
                    : element.type === 'mermaid'
                      ? 'graph TD\n  A[開始] --> B(処理)'
                      : '文章を入力してください...'
            }
          />
          {element.type === 'markdown' && !element.locked && (
            <p className="text-[9px] text-slate-500 leading-tight">
              表の中では Tab / Shift+Tab でセル移動、Enter で行追加（空行で Enter は表を抜けます）
            </p>
          )}
        </div>
      )}

      {/* Typst Presets */}
      {element.type === 'typst' && !element.locked && (
        <div className="pt-2 space-y-1">
          <span className="text-[9px] text-slate-500 block">Typst プリセット (Quick Templates)</span>
          <div className="grid grid-cols-2 gap-1.5">
            {TYPST_PRESETS.map((p) => (
              <button
                key={p.label}
                onClick={() => onUpdate({ text: p.code })}
                className="px-2 py-1 text-[10px] bg-slate-800 hover:bg-slate-700 hover:text-cyan-300 rounded transition text-left truncate cursor-pointer font-medium"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Mermaid Presets */}
      {element.type === 'mermaid' && !element.locked && (
        <div className="pt-2 space-y-1">
          <span className="text-[9px] text-slate-500 block">記述プリセット (Quick Templates)</span>
          <div className="grid grid-cols-2 gap-1.5">
            {MERMAID_PRESETS.map((p) => (
              <button
                key={p.label}
                onClick={() => onUpdate({ text: p.code })}
                className={`px-2 py-1 text-[10px] bg-slate-800 hover:bg-slate-700 hover:text-indigo-300 rounded transition text-left truncate cursor-pointer font-medium ${
                  p.fullWidth ? 'col-span-2' : ''
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* TYPOGRAPHY */}
      {['text', 'markdown', 'latex', 'typst', 'html'].includes(element.type) && (
        <div className="space-y-3.5 border-t border-slate-800/80 pt-4">
          <span className="text-[10px] uppercase font-bold text-slate-500 block">
            タイポグラフィ (Typography)
          </span>

          {['text', 'markdown'].includes(element.type) && (
            <TextStyleBar key={element.id} elements={[element]} />
          )}

          {element.type === 'text' && (
            <div>
              <label className="text-[9px] text-slate-500 block mb-0.5">文字の方向</label>
              <div className="grid grid-cols-2 gap-1">
                {(['horizontal', 'vertical'] as const).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => onUpdate({ writingMode: mode })}
                    disabled={element.locked}
                    aria-pressed={(element.writingMode ?? 'horizontal') === mode}
                    className={`py-1 text-xs rounded border cursor-pointer transition disabled:opacity-40 ${
                      (element.writingMode ?? 'horizontal') === mode
                        ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300 font-semibold'
                        : 'bg-slate-800 border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {mode === 'vertical' ? '縦書き' : '横書き'}
                  </button>
                ))}
              </div>
            </div>
          )}

          {['text', 'markdown'].includes(element.type) && (
            <p className="text-[9px] text-slate-500 leading-tight">
              ルビは「｜漢字《かんじ》」と入力します（｜は全角）
            </p>
          )}

          {['text', 'markdown'].includes(element.type) && (
            <div>
              <label className="text-[9px] text-slate-500 block mb-0.5">
                フォント種類 (Font Family)
              </label>
              <select
                value={element.fontFamily || 'sans-serif'}
                disabled={element.locked}
                onChange={(e) => onUpdate({ fontFamily: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700/60 rounded px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
              >
                {FONT_OPTIONS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[9px] text-slate-500 block mb-0.5">
                サイズ FontSize (px)
              </label>
              <input
                type="number"
                min="6"
                max="120"
                disabled={element.locked}
                value={element.fontSize || 14}
                onChange={(e) => onUpdate({ fontSize: parseInt(e.target.value) || 12 })}
                className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 font-mono"
              />
            </div>
            {element.type === 'text' && (
              <div>
                <label className="text-[9px] text-slate-500 block mb-0.5">太さ (Weight)</label>
                <select
                  value={element.fontWeight || 'normal'}
                  disabled={element.locked}
                  onChange={(e) => onUpdate({ fontWeight: e.target.value })}
                  className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="light">Light</option>
                  <option value="normal">Normal</option>
                  <option value="medium">Medium</option>
                  <option value="semibold">Semibold</option>
                  <option value="bold">Bold</option>
                  <option value="black">Black</option>
                </select>
              </div>
            )}
          </div>

          {element.type === 'text' && (
            <div className="flex items-center justify-between pt-1">
              <div className="flex bg-slate-800 rounded p-0.5 border border-slate-700/60">
                {(['left', 'center', 'right', 'justify'] as const).map((align) => {
                  const icons = {
                    left: <AlignLeft size={13} />,
                    center: <AlignCenter size={13} />,
                    right: <AlignRight size={13} />,
                    justify: <AlignJustify size={13} />,
                  };
                  return (
                    <button
                      key={align}
                      onClick={() => onUpdate({ textAlign: align })}
                      disabled={element.locked}
                      className={`p-1.5 rounded transition ${
                        element.textAlign === align
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                      title={`テキストを${
                        align === 'left'
                          ? '左揃え'
                          : align === 'center'
                            ? '中央揃え'
                            : align === 'right'
                              ? '右揃え'
                              : '均等割付'
                      }`}
                    >
                      {icons[align]}
                    </button>
                  );
                })}
              </div>

              <div className="flex gap-1">
                <button
                  onClick={() =>
                    onUpdate({ fontStyle: element.fontStyle === 'italic' ? 'normal' : 'italic' })
                  }
                  disabled={element.locked}
                  className={`p-1.5 rounded border transition cursor-pointer ${
                    element.fontStyle === 'italic'
                      ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300 font-bold'
                      : 'bg-slate-800 border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                  title="イタリック体 (斜体) 切り替え"
                >
                  <Italic size={13} />
                </button>
                <button
                  onClick={() =>
                    onUpdate({ fontWeight: element.fontWeight === 'bold' ? 'normal' : 'bold' })
                  }
                  disabled={element.locked}
                  className={`p-1.5 rounded border transition cursor-pointer ${
                    element.fontWeight === 'bold'
                      ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300 font-bold'
                      : 'bg-slate-800 border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                  title="ボールド (太字) 切り替え"
                >
                  <Bold size={13} />
                </button>
              </div>
            </div>
          )}

          {element.type === 'text' && (
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="text-[9px] text-slate-500 block mb-0.5">行高 (Line Height)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0.8"
                  max="3"
                  value={element.lineHeight || 1.4}
                  disabled={element.locked}
                  onChange={(e) => onUpdate({ lineHeight: parseFloat(e.target.value) || 1.4 })}
                  className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-slate-200 focus:outline-none focus:border-indigo-500 font-mono"
                />
              </div>
              <div>
                <label className="text-[9px] text-slate-500 block mb-0.5">
                  字間 (Letter Spacing)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="-2"
                  max="10"
                  value={element.letterSpacing || 0}
                  disabled={element.locked}
                  onChange={(e) => onUpdate({ letterSpacing: parseFloat(e.target.value) || 0 })}
                  className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-slate-200 focus:outline-none focus:border-indigo-500 font-mono"
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-[9px] text-slate-500 block mb-0.5">文字色 (Text Color)</label>
            <div className="flex gap-2">
              <input
                type="color"
                value={element.color || '#000000'}
                disabled={element.locked}
                onChange={(e) => onUpdate({ color: e.target.value })}
                className="w-7 h-7 rounded border border-slate-700 bg-transparent cursor-pointer disabled:opacity-40"
              />
              <input
                type="text"
                value={element.color || '#000000'}
                disabled={element.locked}
                onChange={(e) => onUpdate({ color: e.target.value })}
                className="flex-1 bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500 disabled:opacity-40"
              />
            </div>
            <ColorSwatches
              swatches={colorSwatches}
              currentColor={element.color || '#000000'}
              onSelect={(col) => onUpdate({ color: col })}
              onAddSwatch={onAddSwatch}
              locked={element.locked}
            />
          </div>

          {element.type === 'markdown' && (
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <label className="text-[9px] text-slate-500 block mb-0.5">
                  コード色 (Code Color)
                </label>
                <div className="flex gap-2">
                  <input
                    type="color"
                    value={element.codeColor || '#db2777'}
                    disabled={element.locked}
                    onChange={(e) => onUpdate({ codeColor: e.target.value })}
                    className="w-7 h-7 rounded border border-slate-700 bg-transparent cursor-pointer disabled:opacity-40"
                  />
                  <input
                    type="text"
                    value={element.codeColor || '#db2777'}
                    disabled={element.locked}
                    onChange={(e) => onUpdate({ codeColor: e.target.value })}
                    className="flex-1 min-w-0 bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500 disabled:opacity-40"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-[9px] text-slate-500 block mb-0.5">
                  リンク色 (Link Color)
                </label>
                <div className="flex gap-2">
                  <input
                    type="color"
                    value={element.linkColor || '#4f46e5'}
                    disabled={element.locked}
                    onChange={(e) => onUpdate({ linkColor: e.target.value })}
                    className="w-7 h-7 rounded border border-slate-700 bg-transparent cursor-pointer disabled:opacity-40"
                  />
                  <input
                    type="text"
                    value={element.linkColor || '#4f46e5'}
                    disabled={element.locked}
                    onChange={(e) => onUpdate({ linkColor: e.target.value })}
                    className="flex-1 min-w-0 bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500 disabled:opacity-40"
                  />
                </div>
              </div>
              <div className="space-y-1.5 col-span-2">
                <label className="text-[9px] text-slate-500 block mb-0.5">
                  表ヘッダー色 (Table Header)
                </label>
                <div className="flex gap-2">
                  <input
                    type="color"
                    value={element.tableHeaderColor || '#f1f5f9'}
                    disabled={element.locked}
                    onChange={(e) => onUpdate({ tableHeaderColor: e.target.value })}
                    className="w-7 h-7 rounded border border-slate-700 bg-transparent cursor-pointer disabled:opacity-40"
                  />
                  <input
                    type="text"
                    value={element.tableHeaderColor || '#f1f5f9'}
                    disabled={element.locked}
                    onChange={(e) => onUpdate({ tableHeaderColor: e.target.value })}
                    className="flex-1 min-w-0 bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500 disabled:opacity-40"
                  />
                </div>
                <ColorSwatches
                  swatches={colorSwatches}
                  currentColor={element.tableHeaderColor || '#f1f5f9'}
                  onSelect={(col) => onUpdate({ tableHeaderColor: col })}
                  onAddSwatch={onAddSwatch}
                  locked={element.locked}
                />
              </div>
            </div>
          )}

          {['text', 'markdown'].includes(element.type) && (
            <div className="grid grid-cols-2 gap-2 border-t border-slate-800/50 pt-3.5">
              <div>
                <label className="text-[9px] text-slate-500 block mb-0.5">段組み (Columns)</label>
                <select
                  value={element.columnCount || 1}
                  disabled={element.locked}
                  onChange={(e) => onUpdate({ columnCount: parseInt(e.target.value) || 1 })}
                  className="w-full bg-slate-800 border border-slate-700/60 rounded px-2.5 py-1 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
                >
                  <option value={1}>1段 (標準)</option>
                  <option value={2}>2段組み</option>
                  <option value={3}>3段組み</option>
                </select>
              </div>
              <div>
                <label className="text-[9px] text-slate-500 block mb-0.5">
                  回り込み (Text Wrap)
                </label>
                <button
                  onClick={() =>
                    onUpdate({
                      textWrapEnabled: !element.textWrapEnabled,
                      ...(!element.textWrapEnabled && element.wrapGap === undefined
                        ? { wrapGap: DEFAULT_WRAP_GAP }
                        : {}),
                    })
                  }
                  disabled={element.locked}
                  className={`w-full text-center border rounded px-2.5 py-1 text-xs font-semibold cursor-pointer transition select-none ${
                    element.textWrapEnabled
                      ? 'bg-[#D4AF37]/10 border-[#D4AF37] text-[#D4AF37] hover:bg-[#D4AF37]/20'
                      : 'bg-slate-800 border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-700/50'
                  }`}
                  title="重なった画像や図形を自動で回り込みます"
                >
                  {element.textWrapEnabled ? '有効 (On)' : '無効 (Off)'}
                </button>
              </div>
              {element.textWrapEnabled &&
                ((element.columnCount ?? 1) > 1 || element.writingMode === 'vertical' ? (
                  <p className="col-span-2 text-[10px] text-amber-400 leading-snug">
                    段組みと縦書きでは回り込みは働きません。
                  </p>
                ) : (
                  <div className="col-span-2">
                    <label className="flex justify-between text-[9px] text-slate-500 mb-0.5">
                      <span>図形との間隔</span>
                      <span className="font-mono text-slate-300">{element.wrapGap ?? 0}px</span>
                    </label>
                    <input
                      type="range"
                      min="0"
                      max="40"
                      aria-label="図形との間隔"
                      value={element.wrapGap ?? 0}
                      disabled={element.locked}
                      onChange={(e) => onUpdate({ wrapGap: parseInt(e.target.value) })}
                      className="w-full h-1 bg-slate-800 rounded appearance-none cursor-pointer accent-indigo-500"
                    />
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* IMAGE SPECIFIC */}
      {element.type === 'image' && (
        <div className="space-y-3.5 border-t border-slate-800/80 pt-4">
          <span className="text-[10px] uppercase font-bold text-slate-500 block">
            画像プロパティ (Image properties)
          </span>

          <div>
            <label className="text-[9px] text-slate-500 block mb-1">画像ウェブURL</label>
            <div className="relative">
              <input
                type="text"
                value={element.imageUrl || ''}
                disabled={element.locked}
                onChange={(e) => onUpdate({ imageUrl: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700/60 rounded pl-7 pr-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 font-mono"
                placeholder="https://example.com/image.png"
              />
              <Link size={11} className="absolute left-2.5 top-2 text-slate-500" />
            </div>
            {!element.locked && (
              <div className="mt-1.5">
                <VariableInsertBar
                  disabled={element.locked}
                  onInsert={(token) => onUpdate({ imageUrl: (element.imageUrl || '') + token })}
                />
              </div>
            )}
          </div>

          <div>
            <label className="text-[9px] text-slate-500 block mb-1">ローカル画像の追加</label>
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file && !element.locked) readImageFile(file);
              }}
              onClick={() => !element.locked && fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-lg p-3.5 text-center transition cursor-pointer flex flex-col items-center justify-center gap-1 ${
                element.locked
                  ? 'border-slate-800 bg-slate-900/20 opacity-40 cursor-not-allowed'
                  : 'border-slate-700 hover:border-indigo-500 bg-slate-950/20 hover:bg-slate-950/40'
              }`}
            >
              <Upload size={16} className="text-slate-500" />
              <span className="text-[10px] text-slate-300 font-medium">
                クリックして選択、またはドラッグ＆ドロップ
              </span>
              <span className="text-[8px] text-slate-500">PNG, JPG, SVG (1MB以内を推奨)</span>
            </div>
            <input
              type="file"
              ref={fileInputRef}
              disabled={element.locked}
              onChange={(e) => {
                const file = e.target.files?.[0];
                // Reset so that picking the same file again fires a change event.
                e.target.value = '';
                if (file) readImageFile(file);
              }}
              accept="image/*"
              className="hidden"
            />
          </div>

          {element.imageFilters && (
            <div className="space-y-2 border-t border-slate-800/60 pt-3">
              <span className="text-[9px] text-indigo-400 block font-semibold mb-1">
                フィルター補正 (CSS Filters)
              </span>

              <div>
                <div className="flex justify-between text-[9px] text-slate-500 mb-0.5">
                  <span>明るさ (Brightness)</span>
                  <span>{element.imageFilters.brightness}%</span>
                </div>
                <input
                  type="range"
                  min="50"
                  max="150"
                  value={element.imageFilters.brightness}
                  disabled={element.locked}
                  onChange={(e) =>
                    onUpdate({
                      imageFilters: {
                        ...element.imageFilters!,
                        brightness: parseInt(e.target.value),
                      },
                    })
                  }
                  className="w-full h-1 bg-slate-800 rounded appearance-none cursor-pointer accent-indigo-500"
                />
              </div>

              <div>
                <div className="flex justify-between text-[9px] text-slate-500 mb-0.5">
                  <span>コントラスト (Contrast)</span>
                  <span>{element.imageFilters.contrast}%</span>
                </div>
                <input
                  type="range"
                  min="50"
                  max="150"
                  value={element.imageFilters.contrast}
                  disabled={element.locked}
                  onChange={(e) =>
                    onUpdate({
                      imageFilters: {
                        ...element.imageFilters!,
                        contrast: parseInt(e.target.value),
                      },
                    })
                  }
                  className="w-full h-1 bg-slate-800 rounded appearance-none cursor-pointer accent-indigo-500"
                />
              </div>

              <div>
                <div className="flex justify-between text-[9px] text-slate-500 mb-0.5">
                  <span>ぼかし (Blur)</span>
                  <span>{element.imageFilters.blur}px</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="10"
                  value={element.imageFilters.blur}
                  disabled={element.locked}
                  onChange={(e) =>
                    onUpdate({
                      imageFilters: { ...element.imageFilters!, blur: parseInt(e.target.value) },
                    })
                  }
                  className="w-full h-1 bg-slate-800 rounded appearance-none cursor-pointer accent-indigo-500"
                />
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
};
