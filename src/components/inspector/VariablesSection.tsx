import React, { useState } from 'react';
import { Braces, Plus, Trash2 } from 'lucide-react';
import { useDocumentStore } from '../../store/useDocumentStore';
import { sanitizeVariableKey, SYSTEM_VARIABLE_DEFS } from '../../utils/variables';

export const VariablesSection: React.FC = () => {
  const variables = useDocumentStore((s) => s.variables);
  const showVariablePreview = useDocumentStore((s) => s.showVariablePreview);
  const setVariable = useDocumentStore((s) => s.setVariable);
  const renameVariable = useDocumentStore((s) => s.renameVariable);
  const deleteVariable = useDocumentStore((s) => s.deleteVariable);
  const setShowVariablePreview = useDocumentStore((s) => s.setShowVariablePreview);

  const [newKey, setNewKey] = useState('');
  const [newValue, setNewValue] = useState('');
  const [showSystemList, setShowSystemList] = useState(false);

  // Key being renamed and its draft text
  const [renaming, setRenaming] = useState<{ key: string; draft: string } | null>(null);

  const entries = Object.entries(variables);

  const renameTarget = renaming ? sanitizeVariableKey(renaming.draft) : '';
  const renameConflict =
    renaming !== null && renameTarget !== renaming.key && Object.hasOwn(variables, renameTarget);

  const commitRename = () => {
    if (renaming && renameTarget && !renameConflict) renameVariable(renaming.key, renameTarget);
    setRenaming(null);
  };

  const handleAdd = () => {
    const cleanKey = sanitizeVariableKey(newKey);
    if (!cleanKey) return;
    setVariable(cleanKey, newValue);
    setNewKey('');
    setNewValue('');
  };

  return (
    <div className="border-t border-slate-800/80 pt-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Braces size={12} className="text-indigo-400" />
          <span className="text-[10px] uppercase font-bold text-indigo-400 font-display">
            ドキュメント変数 (Variables)
          </span>
        </div>
        <span className="text-[10px] font-mono text-slate-500">{entries.length}件</span>
      </div>

      {/* Preview toggle */}
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-400">変数を展開プレビュー</span>
        <input
          type="checkbox"
          checked={showVariablePreview}
          onChange={(e) => setShowVariablePreview(e.target.checked)}
          className="rounded border-slate-700 bg-slate-800 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
          title="オフにするとキャンバス上に {{変数名}} をそのまま表示します（印刷・PDF書き出し時は常に展開されます）"
        />
      </div>

      {/* Existing custom variables */}
      {entries.length > 0 ? (
        <div className="space-y-1.5">
          {entries.map(([key, value]) => (
            <div
              key={key}
              className="bg-slate-950/50 border border-slate-800 rounded p-1.5 space-y-1"
            >
              <div className="flex items-center justify-between gap-1">
                {renaming?.key === key ? (
                  <input
                    autoFocus
                    value={renaming.draft}
                    onChange={(e) => setRenaming({ key, draft: e.target.value })}
                    onBlur={commitRename}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename();
                      if (e.key === 'Escape') setRenaming(null);
                    }}
                    aria-label="変数名"
                    title={renameConflict ? 'この変数名はすでに使われています' : undefined}
                    className={`flex-1 min-w-0 bg-slate-800 border rounded px-1 py-0.5 text-[10px] font-mono text-indigo-300 focus:outline-none ${
                      renameConflict ? 'border-rose-500' : 'border-indigo-500'
                    }`}
                  />
                ) : (
                  <button
                    onClick={() => setRenaming({ key, draft: key })}
                    className="text-[10px] font-mono text-indigo-300 hover:underline truncate cursor-pointer text-left"
                    title="クリックして変数名を変更（文書内の参照も更新されます）"
                  >
                    {`{{${key}}}`}
                  </button>
                )}
                <button
                  onClick={() => deleteVariable(key)}
                  className="text-slate-500 hover:text-rose-400 p-0.5 rounded transition cursor-pointer"
                  title={`変数 ${key} を削除`}
                >
                  <Trash2 size={11} />
                </button>
              </div>
              <input
                type="text"
                value={value}
                onChange={(e) => setVariable(key, e.target.value)}
                placeholder="値を入力..."
                className="w-full bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[10px] text-slate-500 leading-relaxed">
          カスタム変数を追加すると、テキスト・Markdown・HTML・LaTeX・Typst・Mermaid・画像URL で{' '}
          <code className="text-indigo-300 font-mono">{'{{キー}}'}</code> や{' '}
          <code className="text-indigo-300 font-mono">{'{{キー | 既定値}}'}</code>{' '}
          として展開できます。
        </p>
      )}

      {/* Add new variable form */}
      <div className="bg-slate-950/40 border border-slate-800/80 rounded p-2 space-y-1.5">
        <div className="grid grid-cols-2 gap-1.5">
          <input
            type="text"
            value={newKey}
            onChange={(e) => setNewKey(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
            placeholder="変数名 (例: author)"
            className="bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-[11px] font-mono text-slate-200 focus:outline-none focus:border-indigo-500"
          />
          <input
            type="text"
            value={newValue}
            onChange={(e) => setNewValue(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
            placeholder="値 (例: 山田太郎)"
            className="bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-indigo-500"
          />
        </div>
        <button
          onClick={handleAdd}
          disabled={!newKey.trim()}
          className="w-full flex items-center justify-center gap-1 py-1 bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-500/40 text-indigo-300 rounded text-[10px] font-bold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Plus size={11} />
          <span>変数を追加</span>
        </button>
      </div>

      {/* Built-in system variables reference */}
      <div>
        <button
          onClick={() => setShowSystemList((v) => !v)}
          className="text-[10px] text-slate-400 hover:text-indigo-300 underline cursor-pointer"
        >
          {showSystemList ? '▲ 組み込み変数を隠す' : '▼ 組み込み変数一覧を見る (10個)'}
        </button>
        {showSystemList && (
          <div className="mt-1.5 bg-slate-950/40 border border-slate-800 rounded p-2 space-y-1">
            {SYSTEM_VARIABLE_DEFS.map((v) => (
              <div key={v.key} className="flex items-center justify-between gap-2 text-[10px]">
                <code className="font-mono text-indigo-300">{`{{${v.key}}}`}</code>
                <span className="text-slate-500 truncate">{v.label}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
