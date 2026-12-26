import React from 'react';
import DOMPurify from 'dompurify';
import { DocumentVariables, DTPElement } from '../types';
import { renderShape, getFontFamilyStyle } from '../utils/renderShape';
import { floatStyle, getTextFloats, isVerticalText, textBodyStyle } from '../utils/textBox';
import { ThreadSlice } from '../utils/threadLayout';
import { resolveVariables } from '../utils/variables';
import { useDocumentStore } from '../store/useDocumentStore';
import { KatexElement } from './KatexElement';
import { TypstElement } from './TypstElement';
import { MermaidElement } from './MermaidElement';
import { LightweightMarkdown } from './LightweightMarkdown';
import { TextContent } from './TextContent';

interface ElementContentProps {
  element: DTPElement;
  /** 1-based page number, for {{page}} token substitution. */
  pageIndex: number;
  /** Total (normal) page count, for {{pages}} / {{totalPages}} token substitution. */
  totalPages: number;
  /** Current page display name, for {{pageName}} token substitution. */
  pageName?: string;
  /** Optional per-record variable overrides (used by CSV/JSON data merge). */
  recordVariables?: DocumentVariables;
  /** All elements, used to compute text-wrap floats around images/shapes. */
  allElements?: DTPElement[];
  /** What to show when the element is one of several linked text frames. */
  slice?: ThreadSlice;
  /** When true, render for the print/export container (no editor placeholders). */
  isPrint?: boolean;
}

const boxShadowValue = (shadow: DTPElement['boxShadow']): string => {
  switch (shadow) {
    case 'sm':
      return '0 1px 2px rgba(0,0,0,0.05)';
    case 'md':
      return '0 4px 6px -1px rgba(0,0,0,0.1)';
    case 'lg':
      return '0 10px 15px -3px rgba(0,0,0,0.1)';
    case 'xl':
      return '0 20px 25px -5px rgba(0,0,0,0.1)';
    default:
      return 'none';
  }
};

// Invisible floats that push wrapped text around overlapping images/shapes.
// Rendered in the print/export deck too, so line breaks match the editor.
const renderWrapFloats = (el: DTPElement, allElements?: DTPElement[]) =>
  getTextFloats(el, allElements).map((float) => (
    <div key={`wrap-${float.side}`} style={floatStyle(float)} />
  ));

/** One frame's share of a text running through several frames. */
const ThreadedText: React.FC<{ element: DTPElement; slice: ThreadSlice; isPrint: boolean }> = ({
  element,
  slice,
  isPrint,
}) => {
  const vertical = isVerticalText(element);
  if (slice.text === '' && !isPrint) {
    return (
      <span style={{ opacity: 0.4 }}>
        {slice.index === 0 ? 'テキストを入力...' : '（文章はこの枠まで届いていません）'}
      </span>
    );
  }
  if (!slice.splitsParagraph || element.textAlign !== 'justify') {
    return <TextContent text={slice.text} vertical={vertical} />;
  }
  // The last line here isn't the end of its paragraph, so it is justified too.
  const start = slice.text.lastIndexOf('\n') + 1;
  return (
    <>
      <TextContent text={slice.text.slice(0, start)} vertical={vertical} />
      <div style={{ textAlignLast: 'justify' }}>
        <TextContent text={slice.text.slice(start)} vertical={vertical} />
      </div>
    </>
  );
};

/**
 * Renders the inner content box of a single element (padding/background/border/
 * shadow wrapper plus type-specific body). Shared by the on-screen Canvas and
 * the print/export container so all 7 element types — including Mermaid — render
 * identically in the editor and in exported PDF/PNG.
 *
 * Callers own the outer absolutely-positioned wrapper (left/top/width/height/
 * rotation/opacity) and any selection chrome.
 */
// Memoized: zooming and dragging redraw the canvas on every frame, and laying
// out Markdown, formulas and diagrams again each time would drop frames.
export const ElementContent = React.memo<ElementContentProps>(({
  element: el,
  pageIndex,
  totalPages,
  pageName,
  recordVariables,
  allElements,
  slice,
  isPrint = false,
}) => {
  const projectName = useDocumentStore((s) => s.projectName);
  const customVariables = useDocumentStore((s) => s.variables);
  const showVariablePreview = useDocumentStore((s) => s.showVariablePreview);
  const previewRecord = useDocumentStore((s) => s.mergeData?.records[s.mergePreviewIndex]);

  const shouldResolve = isPrint || showVariablePreview;
  const resolveText = (raw: string): string =>
    shouldResolve
      ? resolveVariables(raw, {
          pageIndex,
          totalPages,
          pageName,
          projectName,
          customVariables,
          recordVariables: recordVariables ?? previewRecord,
        })
      : raw;

  const filterStyle =
    el.type === 'image' && el.imageFilters
      ? {
          filter: `brightness(${el.imageFilters.brightness}%) contrast(${el.imageFilters.contrast}%) saturate(${el.imageFilters.saturate}%) grayscale(${el.imageFilters.grayscale}%) blur(${el.imageFilters.blur}px)`,
        }
      : undefined;

  const vertical = isVerticalText(el);
  const showFloats =
    el.textWrapEnabled && allElements && !vertical && (el.columnCount ?? 1) === 1;

  // Content position within the box. LaTeX/Mermaid default to centered (their
  // historical look); everything else defaults to top-left so existing designs
  // are unchanged until the user picks an alignment.
  const centerDefault = el.type === 'latex' || el.type === 'mermaid';
  const alignH = el.alignH ?? (centerDefault ? 'center' : 'left');
  const alignV = el.alignV ?? (centerDefault ? 'center' : 'top');
  const justifyContent = alignH === 'center' ? 'center' : alignH === 'right' ? 'flex-end' : 'flex-start';
  const alignItems = showFloats ? 'flex-start' : alignV === 'center' ? 'center' : alignV === 'bottom' ? 'flex-end' : 'flex-start';

  return (
    <div
      className="w-full h-full relative overflow-hidden"
      data-thread-overflow={slice?.overflow || undefined}
      style={{
        display: 'flex',
        justifyContent,
        alignItems,
        padding: `${el.padding || 0}px`,
        backgroundColor: el.backgroundColor || 'transparent',
        // Shapes draw their own outline (renderShape); a box border on top would
        // put a second, rectangular frame around circles, stars, etc.
        borderWidth: el.borderWidth && el.type !== 'shape' ? `${el.borderWidth}px` : '0px',
        borderStyle: el.borderStyle || 'none',
        borderColor: el.borderColor || 'transparent',
        borderRadius: `${el.borderRadius || 0}px`,
        boxShadow: boxShadowValue(el.boxShadow),
        boxSizing: 'border-box',
      }}
    >
      {/* 1. TEXT */}
      {el.type === 'text' && (
        <div
          className={`w-full select-none select-text outline-none whitespace-pre-wrap leading-normal ${vertical ? 'h-full' : ''}`}
          data-vertical-text={vertical || undefined}
          style={textBodyStyle(el, !!slice)}
        >
          {renderWrapFloats(el, allElements)}
          {slice ? (
            <ThreadedText element={el} slice={slice} isPrint={isPrint} />
          ) : (
            <TextContent
              text={resolveText(el.text || (isPrint ? '' : 'テキストを入力...'))}
              vertical={vertical}
            />
          )}
        </div>
      )}

      {/* 2. MARKDOWN */}
      {el.type === 'markdown' && (
        <div
          className="w-full"
          style={{
            fontSize: `${el.fontSize || 13}px`,
            color: el.color || '#000000',
            textAlign: el.textAlign || 'left',
            fontFamily: getFontFamilyStyle(el.fontFamily),
            columnCount: el.columnCount || 1,
            columnGap: el.columnCount && el.columnCount > 1 ? '16px' : 'normal',
          }}
        >
          {renderWrapFloats(el, allElements)}
          <LightweightMarkdown
            content={resolveText(el.text || '')}
            codeColor={el.codeColor}
            linkColor={el.linkColor}
            tableHeaderColor={el.tableHeaderColor}
          />
        </div>
      )}

      {/* 3. LATEX */}
      {/* KaTeX builds its output entirely in `em` units, so setting the
          container's font-size scales the whole formula (fractions,
          sub/superscripts, etc.) together while preserving their relative
          proportions — this is the standard way to resize KaTeX output. */}
      {el.type === 'latex' && (
        <div style={{ color: el.color || '#000000', maxWidth: '100%', fontSize: `${el.fontSize || 13}px` }}>
          <KatexElement formula={resolveText(el.text || '')} />
        </div>
      )}

      {/* 3b. TYPST (Rust-native Typst -> vector SVG) */}
      {el.type === 'typst' && (
        <div className="w-full">
          <TypstElement
            source={resolveText(el.text || '')}
            widthPx={Math.max(40, el.width - (el.padding || 0) * 2)}
            fontSizePx={el.fontSize || 13}
            color={el.color || '#1e293b'}
            isPrint={isPrint}
          />
        </div>
      )}

      {/* 4. HTML */}
      {/* fontSize drives a `zoom` factor (relative to a 16px baseline —
          typical default browser sizing, what most standalone HTML is
          designed against) instead of just setting the CSS font-size
          property. zoom scales the whole rendered block uniformly — headings
          with their own hardcoded px sizes, borders, padding, margins, all of
          it — so a pasted HTML snippet keeps its authored proportions while
          still responding to the Font Size control, the same way LaTeX and
          Markdown headings scale relative to their element's size. Plain
          `font-size` would only affect text that doesn't declare its own
          size, leaving hardcoded headings/etc. inert.

          `transform: scale` was tried instead and reverted: since it lays
          out content at a fixed reference width and then visually scales the
          result, it leaves empty space on the right/bottom whenever scale
          isn't exactly 1 (the box's reserved area no longer matches the
          scaled content's footprint). `zoom` re-runs layout at the scaled
          size within the box's *actual* width, so content always reflows to
          fill the box edge-to-edge — more lines at a bigger size, same as
          how the Text/Markdown elements already behave when fontSize grows.
          That reflow is normal (not a bug): a heading rendered 2x bigger in
          the same physical-width box legitimately needs more vertical space,
          same as it would on any web page. */}
      {el.type === 'html' && (
        <div
          className={`w-full h-full dtp-custom-html-block ${isPrint ? 'overflow-hidden' : 'overflow-auto'}`}
          style={{ zoom: (el.fontSize || 16) / 16, ...(el.color ? { color: el.color } : {}) }}
          dangerouslySetInnerHTML={{
            // Sanitized: this HTML may come from an imported .dtp file authored
            // by someone else (e.g. a shared template), not just the current user.
            __html: DOMPurify.sanitize(
              resolveText(el.text || (isPrint ? '' : '<div class="text-gray-400 italic">No HTML configured</div>')),
              { USE_PROFILES: { html: true, svg: true, svgFilters: true } },
            ),
          }}
        />
      )}

      {/* 5. IMAGE */}
      {el.type === 'image' &&
        (el.imageUrl ? (
          <img
            src={resolveText(el.imageUrl)}
            alt="DTP Graphic"
            className="w-full h-full object-cover select-none pointer-events-none"
            style={filterStyle}
            referrerPolicy="no-referrer"
          />
        ) : isPrint ? null : (
          <div className="w-full h-full bg-slate-100 flex flex-col items-center justify-center text-slate-400 border border-dashed border-slate-300 rounded p-2 text-center">
            <span className="text-[10px]">画像URLをインスペクタで設定</span>
          </div>
        ))}

      {/* 6. SHAPE */}
      {el.type === 'shape' && (
        <div className="w-full h-full select-none pointer-events-none">{renderShape(el)}</div>
      )}

      {/* 7. MERMAID */}
      {/* Like image/shape, the diagram always fills the box and scales with
          it (up or down, preserving aspect ratio) rather than sitting at a
          fixed intrinsic size — alignH/alignV don't apply here for the same
          reason they don't apply to image/shape. */}
      {el.type === 'mermaid' && (
        <div className="w-full h-full p-2 overflow-hidden bg-transparent rounded">
          <MermaidElement code={resolveText(el.text || '')} />
        </div>
      )}
    </div>
  );
});
