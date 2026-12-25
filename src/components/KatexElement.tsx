import React, { useMemo } from 'react';
import katex from 'katex';
import DOMPurify from 'dompurify';

interface KatexElementProps {
  formula: string;
  displayMode?: boolean;
}

export const KatexElement: React.FC<KatexElementProps> = ({ formula, displayMode = true }) => {
  const renderedHtml = useMemo(() => {
    if (!formula.trim()) {
      return '<span class="text-gray-400 italic">空の数式 (Double-click to edit)</span>';
    }
    try {
      const rendered = katex.renderToString(formula, {
        displayMode,
        throwOnError: false,
        // `trust: true` enables \href/\includegraphics with arbitrary URLs;
        // since formulas can come from an imported .dtp file authored by
        // someone else, sanitize the output rather than trusting it outright.
        trust: true,
      });
      return DOMPurify.sanitize(rendered, { USE_PROFILES: { html: true, mathMl: true, svg: true, svgFilters: true } });
    } catch (error) {
      console.error('KaTeX rendering error:', error);
      return `<span class="text-red-500 font-mono text-xs block p-1 border border-red-200 bg-red-50 rounded">数式エラー: ${(error as Error).message}</span>`;
    }
  }, [formula, displayMode]);

  return (
    // No w-full/h-full/overflow-auto here: the parent (ElementContent's LaTeX
    // wrapper) is intentionally auto-sized to the formula's natural size (so
    // the "content position" alignH/alignV grid can place it within the
    // element's box). Forcing this to 100% of an auto-sized ancestor made its
    // size indeterminate, which triggered a spurious horizontal scrollbar
    // rendered as a stray bar under the formula.
    <div
      className="katex-element-container"
      dangerouslySetInnerHTML={{ __html: renderedHtml }}
    />
  );
};
