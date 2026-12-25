import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight, FileSpreadsheet, Printer, TriangleAlert } from 'lucide-react';
import { useDocumentStore } from '../../store/useDocumentStore';
import { decodeCsv, parseCsv, toMergeData } from '../../utils/csv';
import { findBleedIssues, getSheetLayout } from '../../utils/printLayout';

const heading = 'flex items-center gap-1.5 text-[10px] uppercase font-bold text-indigo-400 font-display';

/** Bleed and crop marks for handing the file to a print shop. */
export const PrintSection: React.FC = () => {
  const settings = useDocumentStore((s) => s.printSettings);
  const setPrintSettings = useDocumentStore((s) => s.setPrintSettings);
  const preset = useDocumentStore((s) => s.preset);
  const isLandscape = useDocumentStore((s) => s.isLandscape);
  const pages = useDocumentStore((s) => s.pages);
  const elements = useDocumentStore((s) => s.elements);
  const updateElements = useDocumentStore((s) => s.updateElements);
  const setSelectedElementIds = useDocumentStore((s) => s.setSelectedElementIds);

  const sheet = getSheetLayout(preset, isLandscape, settings);
  const issues = findBleedIssues(elements, pages, sheet.pageW, sheet.pageH, sheet.bleed);
  const fixable = issues.flatMap((i) => (i.fix ? [{ id: i.element.id, updates: i.fix }] : []));
  const manual = issues.filter((i) => !i.fix);

  return (
    <div className="border-t border-slate-800/80 pt-4 space-y-3">
      <span className={heading}>
        <Printer size={12} /> 印刷所向け設定
      </span>
      <div className="flex items-center justify-between text-xs">
        <label htmlFor="dtp-bleed" className="text-slate-400">
          塗り足し
        </label>
        <select
          id="dtp-bleed"
          value={settings.bleedMm}
          onChange={(e) => setPrintSettings({ bleedMm: Number(e.target.value) })}
          className="bg-slate-800 border border-slate-700/60 rounded px-2 py-1 text-xs text-slate-200"
        >
          <option value={0}>なし</option>
          <option value={3}>3 mm（標準）</option>
          <option value={5}>5 mm</option>
        </select>
      </div>
      <label className="flex items-center justify-between text-xs text-slate-400">
        トンボを付ける
        <input
          type="checkbox"
          checked={settings.cropMarks}
          onChange={(e) => setPrintSettings({ cropMarks: e.target.checked })}
          className="cursor-pointer"
        />
      </label>
      {sheet.offset > 0 && (
        <p className="text-[10px] text-slate-500 leading-relaxed">
          PDFの用紙は {sheet.sheetMmW}×{sheet.sheetMmH}mm になります（PNGは仕上がりサイズのまま）。
          色はRGBです。
        </p>
      )}
      {issues.length > 0 && (
        <div className="bg-amber-600/10 border border-amber-500/20 rounded-lg p-2.5 text-[11px] text-amber-200 space-y-2">
          <div className="flex gap-1.5">
            <TriangleAlert size={13} className="shrink-0 mt-0.5" />
            <span>紙の端で止まっている要素が{issues.length}件あります。裁断がずれると端に白が出ます。</span>
          </div>
          {fixable.length > 0 && (
            <button
              onClick={() => updateElements(fixable)}
              className="w-full py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 font-semibold cursor-pointer"
            >
              画像・四角形 {fixable.length}件を塗り足しまで伸ばす
            </button>
          )}
          {manual.length > 0 && (
            <button
              onClick={() => setSelectedElementIds([manual[0].element.id])}
              className="w-full py-1 rounded bg-slate-800 hover:bg-slate-700 font-semibold cursor-pointer"
            >
              手動で直す要素を選択（{manual.length}件）
            </button>
          )}
        </div>
      )}
    </div>
  );
};

/** CSV mail merge: one copy of the document per row. */
export const MergeSection: React.FC = () => {
  const mergeData = useDocumentStore((s) => s.mergeData);
  const index = useDocumentStore((s) => s.mergePreviewIndex);
  const setMergeData = useDocumentStore((s) => s.setMergeData);
  const setIndex = useDocumentStore((s) => s.setMergePreviewIndex);
  const pageCount = useDocumentStore((s) => s.pages.filter((p) => !p.isMaster).length);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = async (file: File) => {
    const text = decodeCsv(new Uint8Array(await file.arrayBuffer()));
    const data = toMergeData(file.name, parseCsv(text));
    if (data) setMergeData(data);
    else alert('データを読み取れませんでした。1行目に項目名、2行目以降にデータがあるCSVを選んでください。');
  };

  return (
    <div className="border-t border-slate-800/80 pt-4 space-y-2.5">
      <span className={heading}>
        <FileSpreadsheet size={12} /> 差し込み印刷
      </span>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,.tsv,.txt"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void load(file);
        }}
      />
      {mergeData ? (
        <>
          <div className="text-xs text-slate-300 truncate" title={mergeData.fileName}>
            {mergeData.fileName}
          </div>
          <div className="flex items-center justify-between bg-slate-950/50 border border-slate-800 rounded px-1 py-0.5">
            <button
              onClick={() => setIndex(index - 1)}
              disabled={index === 0}
              aria-label="前のデータ"
              className="p-1 cursor-pointer disabled:opacity-30"
            >
              <ChevronLeft size={14} />
            </button>
            <span className="text-[11px] font-mono">
              {index + 1} / {mergeData.records.length} 件目を表示中
            </span>
            <button
              onClick={() => setIndex(index + 1)}
              disabled={index >= mergeData.records.length - 1}
              aria-label="次のデータ"
              className="p-1 cursor-pointer disabled:opacity-30"
            >
              <ChevronRight size={14} />
            </button>
          </div>
          <div className="flex flex-wrap gap-1">
            {mergeData.columns.map((c) => (
              <code key={c} className="text-[10px] text-emerald-300 bg-emerald-950/40 rounded px-1 py-0.5">
                {`{{${c}}}`}
              </code>
            ))}
          </div>
          <p className="text-[10px] text-slate-500 leading-relaxed">
            書き出すと全{mergeData.records.length}件、{mergeData.records.length * pageCount}
            ページになります。このデータは .dtp ファイルや履歴には含まれません。
          </p>
          <div className="flex gap-1.5 text-[11px] font-semibold">
            <button
              onClick={() => inputRef.current?.click()}
              className="flex-1 py-1 rounded bg-slate-800 hover:bg-slate-700 cursor-pointer"
            >
              差し替え
            </button>
            <button
              onClick={() => setMergeData(null)}
              className="flex-1 py-1 rounded bg-slate-800 hover:bg-slate-700 text-rose-300 cursor-pointer"
            >
              解除
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-[10px] text-slate-500 leading-relaxed">
            1行目が項目名のCSVを読み込むと、{'{{項目名}}'} が1件ずつ置き換わります。
          </p>
          <button
            onClick={() => inputRef.current?.click()}
            className="w-full py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
          >
            CSVを読み込む
          </button>
        </>
      )}
    </div>
  );
};
