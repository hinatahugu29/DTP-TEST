import React, { useEffect, useRef, useState } from 'react';

// Mermaid is by far the largest dependency; load and initialize it only once a
// document actually contains a diagram.
let mermaidPromise: Promise<typeof import('mermaid').default> | null = null;
const loadMermaid = () => (mermaidPromise ??= import('mermaid').then(({ default: mermaid }) => {
  mermaid.initialize({
    startOnLoad: false,
    theme: 'neutral',
    // Diagrams can come from an imported .dtp file written by someone else, and
    // the SVG is injected as-is: 'loose' would let it run scripts in the app.
    securityLevel: 'strict',
    flowchart: { useMaxWidth: true, htmlLabels: true },
  });
  return mermaid;
}));

interface MermaidElementProps {
  code: string;
}

export const MermaidElement: React.FC<MermaidElementProps> = ({ code }) => {
  const [svg, setSvg] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  // Code the current svg/error belongs to; export waits until it catches up.
  const [settledCode, setSettledCode] = useState<string | null>(null);
  const pending = settledCode !== code || undefined;
  const elementId = useRef(`mermaid-${Math.random().toString(36).substring(2, 9)}`);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;

    if (!code.trim()) {
      setSettledCode(code);
      setSvg('<span class="text-gray-400 italic">空の図 (Double-click to edit)</span>');
      setError(null);
      return;
    }

    const renderDiagram = async () => {
      try {
        setError(null);
        const mermaid = await loadMermaid();
        if (!active) return;
        // clean any old residue before drawing
        const existing = document.getElementById(elementId.current);
        if (existing) {
          existing.remove();
        }

        const { svg: renderedSvg } = await mermaid.render(elementId.current, code);
        if (active) {
          setSvg(renderedSvg);
          setSettledCode(code);
        }
      } catch (err) {
        console.error('Mermaid render error:', err);
        if (active) {
          setSettledCode(code);
          setError((err as Error).message || 'Mermaidのレンダリングに失敗しました');
        }
        // Remove any residue element created by mermaid in case of errors
        const residue = document.getElementById(elementId.current);
        if (residue) {
          residue.remove();
        }
      }
    };

    renderDiagram();

    return () => {
      active = false;
    };
  }, [code]);

  // Mermaid hardcodes an inline `max-width: <natural-px>` on the SVG it
  // generates, so the diagram never grows past its own natural size and
  // never shrinks below it either — resizing the element's box has no
  // effect (too-small boxes overflow/scroll, too-large boxes leave dead
  // space). Strip that cap and let the SVG's viewBox scale it to fill the
  // box like an image, in both directions, preserving aspect ratio.
  useEffect(() => {
    const svgEl = containerRef.current?.querySelector('svg');
    if (!svgEl) return;
    svgEl.removeAttribute('style');
    svgEl.setAttribute('width', '100%');
    svgEl.setAttribute('height', '100%');
    if (!svgEl.getAttribute('preserveAspectRatio')) {
      svgEl.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    }
  }, [svg]);

  if (error) {
    return (
      <div data-pending={pending} className="w-full h-full flex flex-col items-center justify-center p-2 text-red-500 font-mono text-xs border border-red-200 bg-red-50 rounded overflow-auto select-text">
        <span className="font-bold mb-1">Mermaidエラー:</span>
        <pre className="whitespace-pre-wrap text-[10px] text-left w-full max-h-full overflow-auto">{error}</pre>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      data-pending={pending}
      className="mermaid-element-container w-full h-full flex items-center justify-center overflow-hidden select-none pointer-events-none"
      dangerouslySetInnerHTML={{ __html: svg || '<div class="text-gray-400 animate-pulse text-xs">図を生成中...</div>' }}
    />
  );
};
