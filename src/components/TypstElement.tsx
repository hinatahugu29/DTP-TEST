import React, { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { isTauriRuntime } from '../utils/fileOutput';

interface TypstElementProps {
  source: string;
  widthPx: number;
  fontSizePx: number;
  color: string;
  isPrint?: boolean;
}

// Simple in-memory LRU-like cache so dragging, re-rendering, and print-deck
// duplication render instantaneously without redundant Rust calls.
const svgCache = new Map<string, string>();
const MAX_CACHE_ENTRIES = 120;

export const TypstElement: React.FC<TypstElementProps> = ({
  source,
  widthPx,
  fontSizePx,
  color,
  isPrint = false,
}) => {
  // Quantize width to 4px buckets so tiny resize jitters hit cache smoothly
  const effectiveWidth = Math.max(40, Math.round(widthPx / 4) * 4);
  const cacheKey = `${effectiveWidth}|${fontSizePx}|${color}|${source}`;

  const [svg, setSvg] = useState<string>(() => svgCache.get(cacheKey) ?? '');
  const [error, setError] = useState<string | null>(null);
  // Source the current svg/error belongs to; export waits until it catches up.
  const [settledKey, setSettledKey] = useState(() => (svgCache.has(cacheKey) ? cacheKey : ''));
  const pending = settledKey !== cacheKey || undefined;

  useEffect(() => {
    const trimmed = source.trim();
    if (!trimmed) {
      setSettledKey(cacheKey);
      setSvg('');
      setError(null);
      return;
    }

    const cached = svgCache.get(cacheKey);
    if (cached !== undefined) {
      setSettledKey(cacheKey);
      setSvg(cached);
      setError(null);
      return;
    }

    if (!isTauriRuntime()) {
      setSettledKey(cacheKey);
      setError('Typst の組版レンダリングはデスクトップアプリ（Tauri）実行時に有効になります。');
      return;
    }

    let cancelled = false;
    // Slight debounce during editing; immediate for print/export
    const delay = isPrint ? 0 : 120;
    const timer = setTimeout(() => {
      invoke<string>('render_typst_svg', {
        source,
        widthPx: effectiveWidth,
        fontSizePx,
        color,
      })
        .then((rendered) => {
          if (cancelled) return;
          if (svgCache.size >= MAX_CACHE_ENTRIES) {
            const firstKey = svgCache.keys().next().value;
            if (firstKey !== undefined) svgCache.delete(firstKey);
          }
          svgCache.set(cacheKey, rendered);
          setSettledKey(cacheKey);
          setSvg(rendered);
          setError(null);
        })
        .catch((err) => {
          if (cancelled) return;
          setSettledKey(cacheKey);
          setError(typeof err === 'string' ? err : String(err));
        });
    }, delay);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [cacheKey, source, effectiveWidth, fontSizePx, color, isPrint]);

  if (error) {
    return (
      <div data-pending={pending} className="w-full h-full p-2 text-[10px] font-mono text-rose-700 bg-rose-50/90 border border-rose-300 rounded overflow-auto whitespace-pre-wrap">
        <div className="font-bold mb-0.5">
          {isTauriRuntime() ? 'Typst コンパイルエラー' : 'Typst プレビュー不可'}
        </div>
        {error}
      </div>
    );
  }

  if (!svg) {
    return isPrint ? (
      <div data-pending={pending} />
    ) : (
      <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-400 italic">
        Typst コードを入力...
      </div>
    );
  }

  // The picture ends exactly at the content, through the middle of a line drawn
  // along its edge, so let the other half show too.
  return (
    <div
      data-pending={pending}
      className="w-full [&>svg]:w-full [&>svg]:h-auto [&>svg]:block [&>svg]:overflow-visible"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
};
