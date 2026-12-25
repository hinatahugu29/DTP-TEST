import { DocumentVariables, DTPElement, Page } from '../types';
import { getThreads } from './threads';
import { resolveVariables, splitVariableTokens } from './variables';

/** The part of a story shown in one frame. */
export interface ThreadSlice {
  /** Text of this frame, variables already filled in. */
  text: string;
  /** The last paragraph goes on in the next frame. */
  splitsParagraph: boolean;
  /** 0-based place in the thread. */
  index: number;
  count: number;
  /** Characters that found no room; only set on the last frame. */
  overflow: number;
}

export interface FlowFrame {
  resolve: (raw: string) => string;
  /** How many characters of `text` fit into the frame. */
  fit: (text: string) => number;
}

export interface FlowResult {
  parts: { text: string; splitsParagraph: boolean }[];
  /** What is left after the last frame. */
  rest: string;
}

/**
 * Pour a text through a series of frames. Variables are filled in frame by
 * frame, so that {{page}} gives the page it ends up on.
 */
export const flowText = (raw: string, frames: FlowFrame[]): FlowResult => {
  let pieces = splitVariableTokens(raw);
  let rest = '';
  const parts = frames.map(({ resolve, fit }) => {
    const values = pieces.map((p) => (p.isToken ? resolve(p.text) : p.text));
    const text = values.join('');
    const cut = text === '' ? 0 : Math.max(0, Math.min(text.length, fit(text)));

    let at = 0;
    pieces = pieces.flatMap((piece, i) => {
      const start = at;
      at += values[i].length;
      if (at <= cut) return [];
      if (start >= cut) return [piece];
      // Cut inside a variable's value: what's left of it is plain text now.
      return [{ text: values[i].slice(cut - start), isToken: false }];
    });
    rest = text.slice(cut);
    const shown = text.slice(0, cut);
    const splitsParagraph = shown !== '' && rest !== '' && !shown.endsWith('\n');
    return {
      // Spaces at a line's end only stay out of its alignment while more text
      // follows, which here is in another frame.
      text: splitsParagraph ? shown.replace(/[ \t]+$/, '') : shown,
      splitsParagraph,
    };
  });
  return { parts, rest };
};

export interface ThreadContext {
  pages: Page[];
  projectName: string;
  customVariables: DocumentVariables;
  recordVariables?: DocumentVariables;
  /** False shows variables as written ({{…}}). */
  resolve: boolean;
}

/** Slices by `sliceKey(page shown on, id of the rendered element)`. */
export type ThreadSlices = Map<string, ThreadSlice>;

export const sliceKey = (pageId: string, elementId: string): string => `${pageId}/${elementId}`;

export const layoutThreads = (
  elements: DTPElement[],
  ctx: ThreadContext,
  fit: (frame: DTPElement, text: string) => number,
): ThreadSlices => {
  const slices: ThreadSlices = new Map();
  const normalPages = ctx.pages.filter((p) => !p.isMaster);
  const pageById = new Map(ctx.pages.map((p) => [p.id, p]));

  const flow = (thread: DTPElement[], pageOf: (el: DTPElement) => Page, idPrefix = '') => {
    // Hidden frames take no text, which would otherwise vanish with them.
    const frames = thread.filter((el) => el.visible);
    const { parts, rest } = flowText(
      thread[0].text ?? '',
      frames.map((el) => {
        const page = pageOf(el);
        return {
          resolve: (raw) =>
            ctx.resolve
              ? resolveVariables(raw, {
                  pageIndex: normalPages.indexOf(page) + 1,
                  totalPages: normalPages.length,
                  pageName: page.name,
                  projectName: ctx.projectName,
                  customVariables: ctx.customVariables,
                  recordVariables: ctx.recordVariables,
                })
              : raw,
          fit: (text) => fit(el, text),
        };
      }),
    );
    frames.forEach((el, i) =>
      slices.set(sliceKey(pageOf(el).id, idPrefix + el.id), {
        ...parts[i],
        index: thread.indexOf(el),
        count: thread.length,
        overflow: i === frames.length - 1 ? rest.trim().length : 0,
      }),
    );
  };

  for (const thread of getThreads(elements)) {
    const ownPages = thread.map((el) => pageById.get(el.pageId));
    if (ownPages.some((page) => !page)) continue;
    flow(thread, (el) => pageById.get(el.pageId)!);
    if (ownPages[0]!.isMaster) {
      for (const page of normalPages) flow(thread, () => page, 'master-bg-');
    }
  }
  return slices;
};
