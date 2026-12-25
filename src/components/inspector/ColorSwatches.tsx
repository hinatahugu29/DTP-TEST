import React from 'react';

interface ColorSwatchesProps {
  swatches: string[];
  currentColor: string;
  onSelect: (color: string) => void;
  onAddSwatch?: (color: string) => void;
  locked?: boolean;
}

export const ColorSwatches: React.FC<ColorSwatchesProps> = ({
  swatches,
  currentColor,
  onSelect,
  onAddSwatch,
  locked = false,
}) => (
  <div className="mt-1.5 space-y-1">
    <div className="flex flex-wrap gap-1">
      {swatches.map((swatch, sIdx) => (
        <button
          key={`${swatch}-${sIdx}`}
          disabled={locked}
          onClick={() => onSelect(swatch)}
          className={`w-5 h-5 rounded border cursor-pointer hover:scale-110 transition flex items-center justify-center ${
            currentColor.toLowerCase() === swatch.toLowerCase()
              ? 'border-indigo-400 ring-1 ring-indigo-400'
              : 'border-slate-800 hover:border-slate-600'
          }`}
          style={{ backgroundColor: swatch }}
          title={swatch}
        />
      ))}
      {!locked &&
        onAddSwatch &&
        currentColor &&
        currentColor !== 'transparent' &&
        !swatches.some((s) => s.toLowerCase() === currentColor.toLowerCase()) && (
          <button
            onClick={() => onAddSwatch(currentColor)}
            className="px-1.5 h-5 rounded border border-dashed border-indigo-500/50 hover:border-indigo-500 hover:bg-indigo-950/20 text-[9px] text-indigo-400 font-medium cursor-pointer transition flex items-center justify-center"
            title="現在の色をスウォッチに追加"
          >
            + 追加
          </button>
        )}
    </div>
  </div>
);
