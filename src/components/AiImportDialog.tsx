import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ClipboardPaste,
  Copy,
  FileJson,
  Layers,
  Sparkles,
  X,
} from 'lucide-react';
import { DTPElement, PRESETS } from '../types';
import type { PersistedProjectData } from '../store/useDocumentStore';
import { parseAiClipboardText } from '../utils/aiClipboard';

export type AiApplyAction =
  | { mode: 'replace-project'; data: PersistedProjectData }
  | { mode: 'replace-page'; elements: DTPElement[]; pageBackgroundColor?: string }
  | { mode: 'append-elements'; elements: DTPElement[] };

interface AiImportDialogProps {
  initialText?: string;
  activePageName: string;
  onApply: (action: AiApplyAction) => void;
  onClose: () => void;
}

type ProjectApplyMode = 'replace-project' | 'replace-page' | 'append-elements';
type ElementsApplyMode = 'append-elements' | 'replace-page';

export const AiImportDialog: React.FC<AiImportDialogProps> = ({
  initialText = '',
  activePageName,
  onApply,
  onClose,
}) => {
  const [rawText, setRawText] = useState(initialText);
  const [projectMode, setProjectMode] = useState<ProjectApplyMode>('replace-project');
  const [elementsMode, setElementsMode] = useState<ElementsApplyMode>('append-elements');
  const [selectedSourcePageId, setSelectedSourcePageId] = useState<string>('');
  const [copiedFixPrompt, setCopiedFixPrompt] = useState(false);
  const [clipboardError, setClipboardError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  const parsed = useMemo(() => {
    if (!rawText.trim()) return null;
    return parseAiClipboardText(rawText);
  }, [rawText]);

  const normalPages = useMemo(
    () => (parsed?.kind === 'project' ? parsed.data.pages.filter((p) => !p.isMaster) : []),
    [parsed],
  );

  useEffect(() => {
    if (normalPages.length > 0 && !normalPages.some((p) => p.id === selectedSourcePageId)) {
      setSelectedSourcePageId(normalPages[0].id);
    }
  }, [normalPages, selectedSourcePageId]);

  const handleReadClipboard = async () => {
    setClipboardError(null);
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setClipboardError('クリップボードが空です。');
        return;
      }
      setRawText(text);
    } catch {
      setClipboardError(
        'クリップボードの読み取りが許可されませんでした。下の欄に Ctrl+V で直接貼り付けてください。',
      );
    }
  };

  const handleCopyFixPrompt = async (prompt: string) => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopiedFixPrompt(true);
      setTimeout(() => setCopiedFixPrompt(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleApply = () => {
    if (!parsed || parsed.kind === 'error') return;

    if (parsed.kind === 'project') {
      if (projectMode === 'replace-project') {
        onApply({ mode: 'replace-project', data: parsed.data });
        return;
      }
      const targetSourcePage =
        normalPages.find((p) => p.id === selectedSourcePageId) ?? normalPages[0];
      const pageElements = targetSourcePage
        ? parsed.data.elements.filter((el) => el.pageId === targetSourcePage.id)
        : [];
      if (projectMode === 'replace-page') {
        onApply({
          mode: 'replace-page',
          elements: pageElements,
          pageBackgroundColor: targetSourcePage?.backgroundColor,
        });
      } else {
        onApply({ mode: 'append-elements', elements: pageElements });
      }
      return;
    }

    if (elementsMode === 'replace-page') {
      onApply({ mode: 'replace-page', elements: parsed.elements });
    } else {
      onApply({ mode: 'append-elements', elements: parsed.elements });
    }
  };

  const canApply = parsed !== null && parsed.kind !== 'error';

  return (
    <div
      className="fixed inset-0 z-[500] bg-black/65 flex items-center justify-center p-6 dtp-no-print"
      onMouseDown={(e) => e.button === 0 && e.target === e.currentTarget && onClose()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="外部AIのJSONを読み込む"
        className="w-full max-w-2xl max-h-[86vh] flex flex-col bg-slate-900 border border-slate-700 rounded-xl shadow-2xl text-slate-200"
      >
        {/* Header */}
        <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-800">
          <Sparkles size={16} className="text-[#D4AF37]" />
          <h2 className="text-sm font-bold flex-1">外部AIのJSONを貼り付けて読み込む</h2>
          <button
            type="button"
            onClick={() => void handleReadClipboard()}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded cursor-pointer transition"
          >
            <ClipboardPaste size={13} className="text-[#D4AF37]" />
            クリップボードから貼付
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="p-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-3">
          <p className="text-[11px] text-slate-400 leading-relaxed">
            ChatGPT・Gemini・Claude などの返答をそのまま丸ごと貼り付けできます（前後の説明文や{' '}
            <code className="text-slate-300">```json</code> ブロックは自動で抽出します）。
            文書全体だけでなく、要素配列（<code className="text-slate-300">[&#123; ... &#125;]</code>
            ）だけの部分貼り付けにも対応しています。
          </p>

          {clipboardError && (
            <div className="text-[11px] text-amber-300 bg-amber-950/40 border border-amber-800/60 rounded-lg px-3 py-2">
              {clipboardError}
            </div>
          )}

          <textarea
            ref={textareaRef}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="ここに外部AIの回答（または .dtp JSON）を Ctrl+V で貼り付けてください..."
            rows={9}
            className="w-full bg-slate-950 border border-slate-700 focus:border-[#D4AF37] rounded-lg p-3 text-xs font-mono text-slate-200 placeholder:text-slate-600 focus:outline-none resize-y"
          />

          {/* Parse preview */}
          {parsed?.kind === 'project' && (
            <div className="bg-slate-950/60 border border-emerald-800/60 rounded-lg p-3 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <FileJson size={16} className="text-emerald-400 shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-emerald-300">
                      DTP 文書を検出：{parsed.data.projectName}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {PRESETS[parsed.data.preset].name}（
                      {parsed.data.isLandscape ? '横向き' : '縦向き'}）・通常{' '}
                      {parsed.stats.normalPages} ページ
                      {parsed.stats.masterPages > 0
                        ? ` / マスター ${parsed.stats.masterPages}`
                        : ''}
                      ・{parsed.stats.elementCount} 要素
                    </div>
                  </div>
                </div>
              </div>

              {/* Apply mode selector */}
              <div className="space-y-1.5 pt-1 border-t border-slate-800">
                <div className="text-[11px] font-semibold text-slate-300">反映方法</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setProjectMode('replace-project')}
                    className={`px-2.5 py-2 rounded-lg border text-left transition cursor-pointer ${
                      projectMode === 'replace-project'
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-white'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-semibold">文書まるごと置換</div>
                    <div className="text-[10px] opacity-75 mt-0.5">
                      直前の状態は版の履歴に保存
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setProjectMode('replace-page')}
                    className={`px-2.5 py-2 rounded-lg border text-left transition cursor-pointer ${
                      projectMode === 'replace-page'
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-white'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-semibold">現在ページだけ差替</div>
                    <div className="text-[10px] opacity-75 mt-0.5 truncate">
                      対象：{activePageName}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setProjectMode('append-elements')}
                    className={`px-2.5 py-2 rounded-lg border text-left transition cursor-pointer ${
                      projectMode === 'append-elements'
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-white'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-semibold">現在ページへ要素追加</div>
                    <div className="text-[10px] opacity-75 mt-0.5">ID重複は自動で回避</div>
                  </button>
                </div>

                {projectMode !== 'replace-project' && normalPages.length > 1 && (
                  <div className="flex items-center gap-2 pt-1">
                    <label className="text-[11px] text-slate-400">取り込む元ページ：</label>
                    <select
                      value={selectedSourcePageId}
                      onChange={(e) => setSelectedSourcePageId(e.target.value)}
                      className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-[#D4AF37]"
                    >
                      {normalPages.map((p, idx) => (
                        <option key={p.id} value={p.id}>
                          {idx + 1}. {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {parsed.warnings.length > 0 && (
                <div className="bg-amber-950/35 border border-amber-800/60 rounded-lg p-2.5 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                    <AlertTriangle size={13} />
                    事前チェックの注意点（そのまま読み込めます）
                  </div>
                  <ul className="text-[11px] text-amber-200/85 list-disc pl-4 space-y-0.5">
                    {parsed.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {parsed?.kind === 'elements' && (
            <div className="bg-slate-950/60 border border-sky-800/60 rounded-lg p-3 space-y-3">
              <div className="flex items-center gap-2">
                <Layers size={16} className="text-sky-400 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-sky-300">
                    パーツ（要素配列）を検出：{parsed.elements.length} 要素
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    対象ページ：{activePageName}（ID 重複は自動で振り直します）
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setElementsMode('append-elements')}
                  className={`px-2.5 py-2 rounded-lg border text-left transition cursor-pointer ${
                    elementsMode === 'append-elements'
                      ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="text-xs font-semibold">現在のページに追加</div>
                  <div className="text-[10px] opacity-75 mt-0.5">既存の要素はそのまま残します</div>
                </button>
                <button
                  type="button"
                  onClick={() => setElementsMode('replace-page')}
                  className={`px-2.5 py-2 rounded-lg border text-left transition cursor-pointer ${
                    elementsMode === 'replace-page'
                      ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="text-xs font-semibold">現在のページを差し替え</div>
                  <div className="text-[10px] opacity-75 mt-0.5">このページの要素だけ置き換え</div>
                </button>
              </div>
            </div>
          )}

          {parsed?.kind === 'error' && (
            <div className="bg-rose-950/40 border border-rose-800/60 rounded-lg p-3 space-y-2">
              <div className="flex items-start gap-2 text-xs text-rose-300">
                <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                <span>{parsed.message}</span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyFixPrompt(parsed.aiFixPrompt)}
                className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold bg-rose-900/60 hover:bg-rose-800/70 text-rose-100 border border-rose-700/60 rounded cursor-pointer transition"
              >
                {copiedFixPrompt ? <Check size={12} /> : <Copy size={12} />}
                {copiedFixPrompt
                  ? '修正依頼プロンプトをコピーしました'
                  : '外部AIへの修正依頼プロンプトをコピー'}
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded cursor-pointer transition"
          >
            キャンセル
          </button>
          <button
            type="button"
            disabled={!canApply}
            onClick={handleApply}
            className={`px-4 py-1.5 text-xs font-bold rounded transition ${
              canApply
                ? 'bg-[#D4AF37] hover:bg-[#e0be4e] text-slate-950 cursor-pointer'
                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            紙面に反映する
          </button>
        </div>
      </div>
    </div>
  );
};
