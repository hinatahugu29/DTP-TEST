import { DTPElement, Page } from '../types';
import { TEXT_STYLE_KEYS } from './textStyles';

/**
 * Text threading: a story that runs through several text frames.
 *
 * Frames are linked through `nextFrameId`. The first frame owns the whole
 * text; the others only show the part that reaches them. The story reads as
 * one piece, so its typography is shared by every frame, while size, padding,
 * columns and text wrap stay individual.
 */
const SHARED_KEYS = [...TEXT_STYLE_KEYS, 'styleId', 'writingMode'] as const;

export type ElementChange = { id: string; updates: Partial<DTPElement> };

/** All threads of two or more frames, each in reading order. */
export const getThreads = (elements: DTPElement[]): DTPElement[][] => {
  if (!elements.some((el) => el.nextFrameId)) return [];
  const byId = new Map(elements.map((el) => [el.id, el]));
  const linkedTo = new Set(elements.map((el) => el.nextFrameId));
  return elements
    .filter((el) => el.nextFrameId && !linkedTo.has(el.id))
    .map((head) => {
      const thread: DTPElement[] = [];
      const seen = new Set<string>();
      for (
        let el: DTPElement | undefined = head;
        el && !seen.has(el.id);
        el = el.nextFrameId ? byId.get(el.nextFrameId) : undefined
      ) {
        seen.add(el.id);
        thread.push(el);
      }
      return thread;
    })
    .filter((thread) => thread.length > 1);
};

/** The thread a frame belongs to; just the frame itself when it isn't linked. */
export const getThreadOf = (elements: DTPElement[], id: string): DTPElement[] =>
  getThreads(elements).find((thread) => thread.some((el) => el.id === id)) ??
  elements.filter((el) => el.id === id);

const patch = (elements: DTPElement[], changes: Map<string, Partial<DTPElement>>): DTPElement[] =>
  changes.size === 0
    ? elements
    : elements.map((el) => (changes.has(el.id) ? { ...el, ...changes.get(el.id) } : el));

/** Drop links that lead nowhere, form a loop, or share a target (damaged files). */
export const repairThreads = (elements: DTPElement[]): DTPElement[] => {
  const byId = new Map(elements.map((el) => [el.id, el]));
  const next = new Map<string, string>();
  const taken = new Set<string>();
  const broken = new Map<string, Partial<DTPElement>>();
  for (const el of elements) {
    const target = el.nextFrameId;
    if (target === undefined) continue;
    let loops = false;
    for (let id: string | undefined = target; id && !loops; id = next.get(id)) loops = id === el.id;
    if (el.type !== 'text' || byId.get(target)?.type !== 'text' || taken.has(target) || loops) {
      broken.set(el.id, { nextFrameId: undefined });
    } else {
      next.set(el.id, target);
      taken.add(target);
    }
  }
  return patch(elements, broken);
};

const joinTexts = (a: string, b: string): string =>
  !a || !b || a.endsWith('\n') ? a + b : `${a}\n${b}`;

/**
 * Why two frames can't be linked, or null when they can. `from` has to be the
 * last frame of its thread and `to` the first of another.
 */
export const linkProblem = (
  elements: DTPElement[],
  pages: Page[],
  fromId: string,
  toId: string,
): string | null => {
  const from = elements.find((el) => el.id === fromId);
  const to = elements.find((el) => el.id === toId);
  if (!from || from.type !== 'text' || from.nextFrameId) return 'この枠からは連結できません。';
  if (!to || to.type !== 'text') return 'つなげるのはテキスト要素だけです。';
  if (to.locked) return 'ロック中の枠にはつなげません。';
  if (getThreadOf(elements, fromId).some((el) => el.id === toId)) return '同じ連結の中の枠です。';
  if (elements.some((el) => el.nextFrameId === toId)) {
    return 'ほかの連結の途中にある枠です。連結の先頭の枠を選んでください。';
  }
  const isMaster = (el: DTPElement) => !!pages.find((p) => p.id === el.pageId)?.isMaster;
  // Master content repeats on every page, so a story can't run in or out of it.
  if (isMaster(from) !== isMaster(to)) return 'マスターページと通常ページの枠はつなげません。';
  return null;
};

/** Let the text of `from`'s thread continue in `to`, appending what `to` held. */
export const linkFrames = (
  elements: DTPElement[],
  fromId: string,
  toId: string,
  /** Sample text of an untouched element, which isn't worth keeping. */
  placeholder?: string,
): DTPElement[] => {
  const [head] = getThreadOf(elements, fromId);
  const added = getThreadOf(elements, toId);
  if (!head || added.length === 0) return elements;
  const addedText = added[0].text === placeholder ? '' : (added[0].text ?? '');
  const shared = Object.fromEntries(SHARED_KEYS.map((key) => [key, head[key]]));

  const changes = new Map<string, Partial<DTPElement>>();
  for (const el of added) changes.set(el.id, { ...shared, text: '' });
  changes.set(head.id, { text: joinTexts(head.text ?? '', addedText) });
  changes.set(fromId, { ...changes.get(fromId), nextFrameId: toId });
  return patch(elements, changes);
};

/** End the thread at this frame; the text stays with the part before the cut. */
export const cutThreadAfter = (elements: DTPElement[], id: string): DTPElement[] =>
  patch(elements, new Map([[id, { nextFrameId: undefined }]]));

/**
 * Take frames out of their threads, joining up what remains. The text moves to
 * the first frame left, so it is only lost when the whole thread goes.
 */
const bypass = (elements: DTPElement[], ids: Set<string>): DTPElement[] => {
  const changes = new Map<string, Partial<DTPElement>>();
  for (const thread of getThreads(elements)) {
    if (!thread.some((el) => ids.has(el.id))) continue;
    const rest = thread.filter((el) => !ids.has(el.id));
    rest.forEach((el, i) => changes.set(el.id, { nextFrameId: rest[i + 1]?.id }));
    if (rest.length > 0 && rest[0] !== thread[0]) {
      changes.set(rest[0].id, { ...changes.get(rest[0].id), text: thread[0].text });
    }
  }
  return patch(elements, changes);
};

export const removeElements = (elements: DTPElement[], ids: Set<string>): DTPElement[] =>
  bypass(elements, ids).filter((el) => !ids.has(el.id));

/** Keep the frame on the page, but as an empty one of its own. */
export const detachFrame = (elements: DTPElement[], id: string): DTPElement[] =>
  getThreadOf(elements, id).length < 2
    ? elements
    : patch(
        bypass(elements, new Set([id])),
        new Map([[id, { nextFrameId: undefined, text: '' }]]),
      );

/**
 * The given elements as they should be copied: linked only among themselves,
 * with the first frame of each thread carrying its whole text.
 */
export const extractForCopy = (elements: DTPElement[], ids: string[]): DTPElement[] => {
  const wanted = new Set(ids);
  const others = new Set(elements.filter((el) => !wanted.has(el.id)).map((el) => el.id));
  return removeElements(elements, others);
};

/** Point the links of freshly copied elements at the copies. */
export const relinkCopies = (copies: DTPElement[], newIds: Map<string, string>): DTPElement[] =>
  copies.map((el) =>
    el.nextFrameId ? { ...el, nextFrameId: newIds.get(el.nextFrameId) } : el,
  );

/** Send edits of linked frames where they belong: text to the first, typography to all. */
export const routeThreadChanges = (
  elements: DTPElement[],
  changes: ElementChange[],
): ElementChange[] => {
  const threads = getThreads(elements);
  if (threads.length === 0) return changes;
  return changes.flatMap(({ id, updates }) => {
    const thread = threads.find((t) => t.some((el) => el.id === id));
    if (!thread) return [{ id, updates }];

    const { text, ...own } = updates;
    const shared = Object.fromEntries(
      SHARED_KEYS.filter((key) => key in updates).map((key) => [key, updates[key]]),
    );
    const routed: ElementChange[] = [{ id, updates: own }];
    if ('text' in updates) routed.push({ id: thread[0].id, updates: { text } });
    if (Object.keys(shared).length > 0) {
      routed.push(...thread.filter((el) => el.id !== id).map((el) => ({ id: el.id, updates: shared })));
    }
    return routed;
  });
};

/** Add the other frames of any thread the given ones belong to. */
export const withThreadMembers = (elements: DTPElement[], ids: string[]): Set<string> => {
  const all = new Set(ids);
  for (const thread of getThreads(elements)) {
    if (thread.some((el) => all.has(el.id))) thread.forEach((el) => all.add(el.id));
  }
  return all;
};
