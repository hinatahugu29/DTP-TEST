import React, { useState } from 'react';
import { Braces } from 'lucide-react';
import { useDocumentStore } from '../../store/useDocumentStore';
import { SYSTEM_VARIABLE_DEFS } from '../../utils/variables';

interface VariableInsertBarProps {
  disabled?: boolean;
  onInsert: (token: string) => void;
}

const QUICK_SYSTEM_KEYS = ['page', 'pages', 'pageName', 'projectName', 'date', 'dateJP'];

export const VariableInsertBar: React.FC<VariableInsertBarProps> = ({ disabled, onInsert }) => {
  const variables = useDocumentStore((s) => s.variables);
  const mergeColumns = useDocumentStore((s) => s.mergeData?.columns);
  const [expanded, setExpanded] = useState(false);

  const customKeys = Object.keys(variables);
  const systemItems = SYSTEM_VARIABLE_DEFS.filter((v) =>
    expanded ? true : QUICK_SYSTEM_KEYS.includes(v.key),
  );

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1 text-[9px] text-slate-500">
          <Braces size={10} className="text-indigo-400" />
          <span>変数を挿入</span>
        </span>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="text-[9px] text-slate-500 hover:text-indigo-300 cursor-pointer"
        >
          {expanded ? '折りたたむ' : 'すべて表示'}
        </button>
      </div>
      <div className="flex flex-wrap gap-1">
        {mergeColumns?.map((key) => (
          <button
            key={`merge-${key}`}
            type="button"
            disabled={disabled}
            onClick={() => onInsert(`{{${key}}}`)}
            className="px-1.5 py-0.5 text-[9px] font-mono bg-emerald-950/60 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-500/40 rounded cursor-pointer transition disabled:opacity-40"
            title="差し込みデータの項目"
          >
            {`{{${key}}}`}
          </button>
        ))}
        {customKeys.map((key) => (
          <button
            key={`custom-${key}`}
            type="button"
            disabled={disabled}
            onClick={() => onInsert(`{{${key}}}`)}
            className="px-1.5 py-0.5 text-[9px] font-mono bg-indigo-950/60 hover:bg-indigo-600/40 text-indigo-300 border border-indigo-500/40 rounded cursor-pointer transition disabled:opacity-40"
            title={`カスタム変数: ${variables[key] || '(空)'}`}
          >
            {`{{${key}}}`}
          </button>
        ))}
        {systemItems.map((v) => (
          <button
            key={`sys-${v.key}`}
            type="button"
            disabled={disabled}
            onClick={() => onInsert(`{{${v.key}}}`)}
            className="px-1.5 py-0.5 text-[9px] font-mono bg-slate-800/90 hover:bg-slate-700 text-slate-300 border border-slate-700/70 rounded cursor-pointer transition disabled:opacity-40"
            title={`${v.label} (例: ${v.example})`}
          >
            {`{{${v.key}}}`}
          </button>
        ))}
      </div>
    </div>
  );
};
