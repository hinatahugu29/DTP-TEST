import type { CSSProperties } from 'react';
import { DTPElement } from '../types';
import { splitTextRuns } from './japaneseText';
import { getFontFamilyStyle, getFontWeightStyle } from './renderShape';
import { computeWrapFloats, WrapFloat } from './textWrap';

export const isVerticalText = (el: DTPElement): boolean =>
  el.type === 'text' && el.writingMode === 'vertical';

/** Size of the box inside padding and border. */
const contentSize = (el: DTPElement) => {
  const border = el.borderStyle && el.borderStyle !== 'none' ? el.borderWidth || 0 : 0;
  const inset = ((el.padding || 0) + border) * 2;
  return { width: Math.max(0, el.width - inset), height: Math.max(0, el.height - inset) };
};

/**
 * Floats that keep text clear of overlapping images. They only land where the
 * images are in a single horizontal column starting at the top of the box.
 */
export const getTextFloats = (el: DTPElement, allElements?: DTPElement[]): WrapFloat[] =>
  el.textWrapEnabled && allElements && !isVerticalText(el) && (el.columnCount ?? 1) === 1
    ? computeWrapFloats(el, allElements)
    : [];

export const floatStyle = ({ side, width, height, shape }: WrapFloat): CSSProperties => ({
  float: side,
  width: `${width}px`,
  height: `${height}px`,
  shapeOutside: shape,
  pointerEvents: 'none',
});

/** Style of a text element's body, shared by rendering and measuring. */
export const textBodyStyle = (el: DTPElement, isThreaded: boolean): CSSProperties => {
  const columns = el.columnCount || 1;
  return {
    writingMode: isVerticalText(el) ? 'vertical-rl' : 'horizontal-tb',
    whiteSpace: 'pre-wrap',
    fontSize: `${el.fontSize || 14}px`,
    fontWeight: getFontWeightStyle(el.fontWeight),
    fontStyle: el.fontStyle || 'normal',
    textAlign: el.textAlign || 'left',
    color: el.color || '#000000',
    lineHeight: el.lineHeight || 1.4,
    letterSpacing: el.letterSpacing ? `${el.letterSpacing}px` : 'normal',
    fontFamily: getFontFamilyStyle(el.fontFamily),
    // Even a single column is a column box, whose overflow goes sideways into
    // further columns instead of down.
    columnCount: columns > 1 ? columns : 'auto',
    columnGap: columns > 1 ? '16px' : 'normal',
    ...(isThreaded && {
      // Screens may round letter widths where print doesn't; a line breaking
      // differently would push text out of a frame filled to the brim.
      textRendering: 'geometricPrecision',
      ...(columns > 1 && { columnFill: 'auto', height: '100%' }),
    }),
  };
};

interface Run {
  start: number;
  end: number;
  node: Text;
  /** Ruby and upright pairs move to the next frame as a whole. */
  atomic: boolean;
}

/** The same markup `TextContent` renders, with the source position of each run. */
const buildRuns = (parent: HTMLElement, text: string, vertical: boolean): Run[] => {
  let at = 0;
  return splitTextRuns(text, vertical).map((run) => {
    const start = at;
    if (run.kind === 'ruby') {
      const ruby = parent.appendChild(document.createElement('ruby'));
      const node = ruby.appendChild(document.createTextNode(run.base));
      ruby.appendChild(document.createElement('rt')).textContent = run.ruby;
      at += run.base.length + run.ruby.length + 3; // ｜《》
      return { start, end: at, node, atomic: true };
    }
    const node = document.createTextNode(run.text);
    at += run.text.length;
    if (run.kind === 'upright') {
      const span = parent.appendChild(document.createElement('span'));
      span.style.textCombineUpright = 'all';
      span.appendChild(node);
    } else {
      parent.appendChild(node);
    }
    return { start, end: at, node, atomic: run.kind === 'upright' };
  });
};

/**
 * Move a cut past the spaces and line break that end the last line that fits.
 * Browsers may report them on the line after, where they would show up as an
 * indent or a blank line at the top of the next frame.
 */
export const completeLine = (text: string, cut: number): number => {
  if (cut === 0 || text[cut - 1] === '\n') return cut;
  let end = cut;
  while (text[end] === ' ' || text[end] === '\t') end++;
  return text[end] === '\n' ? end + 1 : end;
};

const measureFit = (el: DTPElement, floats: WrapFloat[], text: string): number => {
  const { width, height } = contentSize(el);
  const vertical = isVerticalText(el);
  const columns = el.columnCount || 1;

  const host = document.createElement('div');
  host.style.cssText =
    'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;z-index:-1;contain:layout;';
  const body = host.appendChild(document.createElement('div'));
  Object.assign(body.style, textBodyStyle(el, true), {
    width: `${width}px`,
    height: `${height}px`,
  });
  for (const float of floats) {
    Object.assign(
      body.appendChild(document.createElement('div')).style,
      floatStyle(float),
      { cssFloat: float.side },
    );
  }
  const runs = buildRuns(body, text, vertical);
  document.body.appendChild(host);

  try {
    const origin = body.getBoundingClientRect();
    const range = document.createRange();
    const runAt = (offset: number): Run => {
      let lo = 0;
      let hi = runs.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (runs[mid].start <= offset) lo = mid;
        else hi = mid - 1;
      }
      return runs[lo];
    };
    const rectsAt = (offset: number): DOMRect[] => {
      const run = runAt(offset);
      if (run.atomic) range.selectNodeContents(run.node);
      else {
        range.setStart(run.node, offset - run.start);
        range.setEnd(run.node, offset - run.start + 1);
      }
      return [...range.getClientRects()];
    };
    const tolerance = 0.5;
    const isRectOut = (r: DOMRect): boolean => {
      const top = r.top - origin.top;
      const left = r.left - origin.left;
      if (vertical) {
        return left < -tolerance || (columns > 1 && top > height - tolerance);
      }
      return (
        top + r.height > height + tolerance || (columns > 1 && left > width - tolerance)
      );
    };
    // Collapsed characters have no box of their own; they go with the one before.
    const isOut = (offset: number): boolean => {
      for (let i = offset; i >= 0; i = runAt(i).atomic ? runAt(i).start - 1 : i - 1) {
        const rects = rectsAt(i);
        if (rects.length > 0) return rects.some(isRectOut);
      }
      return false;
    };

    if (!isOut(text.length - 1)) return text.length;
    // Text runs in reading order, so everything after the first character that
    // is out is out as well.
    let lo = 0;
    let hi = text.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (isOut(mid)) hi = mid;
      else lo = mid + 1;
    }
    const run = runAt(lo);
    if (run.atomic) return run.start;
    return completeLine(text, lo);
  } finally {
    host.remove();
  }
};

const cache = new Map<string, number>();
const MAX_CACHE = 400;

let fontsVersion = 0;
const fontListeners = new Set<() => void>();
if (typeof document !== 'undefined' && document.fonts) {
  // Text measured before its font arrived has to be measured again.
  document.fonts.addEventListener('loadingdone', () => {
    cache.clear();
    fontsVersion++;
    fontListeners.forEach((notify) => notify());
  });
}
export const getFontsVersion = (): number => fontsVersion;
export const subscribeToFonts = (notify: () => void): (() => void) => {
  fontListeners.add(notify);
  return () => fontListeners.delete(notify);
};

/** How many characters of `text` fit into a text element. */
export const fitText = (el: DTPElement, allElements: DTPElement[], text: string): number => {
  const floats = getTextFloats(el, allElements);
  const { width, height } = contentSize(el);
  const key = JSON.stringify([width, height, textBodyStyle(el, true), floats, text]);
  const known = cache.get(key);
  if (known !== undefined) return known;

  // Laying out a whole book for every frame would be slow, so start with a bit
  // more than a frame of this size holds in Japanese and take more as needed.
  // The margin keeps the cut clear of whatever the excerpt breaks off.
  const margin = 100;
  const fullWidthChars = (width * height) / ((el.fontSize || 14) ** 2 * (el.lineHeight || 1.4));
  let limit = Math.ceil(fullWidthChars * 1.2) + 200;
  let fit = measureFit(el, floats, text.slice(0, limit));
  while (limit < text.length && fit > limit - margin) {
    limit *= 3;
    fit = measureFit(el, floats, text.slice(0, limit));
  }

  if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value!);
  cache.set(key, fit);
  return fit;
};
