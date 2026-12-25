import { describe, expect, it } from 'vitest';
import { DTPElement, Page } from '../../types';
import { completeLine } from '../textBox';
import { flowText, layoutThreads, sliceKey } from '../threadLayout';
import {
  cutThreadAfter,
  detachFrame,
  extractForCopy,
  getThreadOf,
  linkFrames,
  linkProblem,
  removeElements,
  repairThreads,
  routeThreadChanges,
} from '../threads';

const frame = (id: string, extra: Partial<DTPElement> = {}): DTPElement => ({
  id, type: 'text', x: 0, y: 0, width: 100, height: 100, rotation: 0, opacity: 1,
  locked: false, visible: true, pageId: 'p1', ...extra,
});
const page = (id: string, isMaster = false): Page => ({
  id, name: id, backgroundColor: '#fff', isMaster,
});
const abc = () => [
  frame('a', { text: '本文', nextFrameId: 'b' }),
  frame('b', { nextFrameId: 'c' }),
  frame('c'),
];
const ids = (elements: DTPElement[], id: string) => getThreadOf(elements, id).map((el) => el.id);
const find = (elements: DTPElement[], id: string) => elements.find((el) => el.id === id)!;

/** Fits a fixed number of characters. */
const holds = (n: number, resolve = (raw: string) => raw) => ({ resolve, fit: () => n });

describe('flowText', () => {
  it('pours the text through the frames and reports what is left', () => {
    const { parts, rest } = flowText('一二三四五六七', [holds(2), holds(3)]);
    expect(parts.map((p) => p.text)).toEqual(['一二', '三四五']);
    expect(rest).toBe('六七');
  });

  it('marks only frames that end inside a paragraph', () => {
    const { parts } = flowText('一二\n三四五', [holds(3), holds(2), holds(9)]);
    expect(parts.map((p) => p.splitsParagraph)).toEqual([false, true, false]);
  });

  it('fills in a variable for the frame it lands in', () => {
    const onPage = (n: number) => (raw: string) => raw.replace('{{page}}', String(n));
    const { parts } = flowText('あ{{page}}い{{page}}', [holds(2, onPage(1)), holds(9, onPage(2))]);
    expect(parts.map((p) => p.text)).toEqual(['あ1', 'い2']);
  });

  it('continues a value split between frames instead of repeating it', () => {
    const { parts, rest } = flowText('{{名}}様', [holds(3, () => 'ABCDE'), holds(9, () => 'WRONG')]);
    expect(parts.map((p) => p.text)).toEqual(['ABC', 'DE様']);
    expect(rest).toBe('');
  });

  it('drops the space a line is broken at from both frames', () => {
    const text = 'over 12 lazy dogs';
    const cut = completeLine(text, 7);
    expect(cut).toBe(8);
    const { parts } = flowText(text, [holds(cut), holds(99)]);
    expect(parts.map((p) => p.text)).toEqual(['over 12', 'lazy dogs']);
  });

  it('keeps a line break with the line it ends, but not an indent or blank line', () => {
    expect(completeLine('あい \nう', 2)).toBe(4);
    expect(completeLine('あい\n  う', 3)).toBe(3);
    expect(completeLine('あい\n\nう', 3)).toBe(3);
  });

  it('passes the text on when a frame is too small for any of it', () => {
    expect(flowText('一二', [holds(0), holds(9)]).parts.map((p) => p.text)).toEqual(['', '一二']);
  });
});

describe('layoutThreads', () => {
  const ctx = {
    pages: [page('p1'), page('p2'), page('m', true)],
    projectName: '',
    customVariables: {},
    resolve: true,
  };

  it('skips hidden frames and reports overflow on the last one', () => {
    const elements = abc().map((el) =>
      el.id === 'a' ? { ...el, text: '一二三四五' } : el.id === 'b' ? { ...el, visible: false } : el,
    );
    const slices = layoutThreads(elements, ctx, () => 2);
    expect(slices.get(sliceKey('p1', 'a'))).toMatchObject({ text: '一二', overflow: 0, index: 0 });
    expect(slices.has(sliceKey('p1', 'b'))).toBe(false);
    expect(slices.get(sliceKey('p1', 'c'))).toMatchObject({ text: '三四', overflow: 1, index: 2 });
  });

  it('lays a thread on a master page out for every page', () => {
    const elements = [
      frame('a', { pageId: 'm', text: '{{page}}/{{pages}}', nextFrameId: 'b' }),
      frame('b', { pageId: 'm' }),
    ];
    const slices = layoutThreads(elements, ctx, () => 2);
    expect(slices.get(sliceKey('p1', 'master-bg-a'))?.text).toBe('1/');
    expect(slices.get(sliceKey('p2', 'master-bg-a'))?.text).toBe('2/');
    expect(slices.get(sliceKey('p2', 'master-bg-b'))?.text).toBe('2');
  });
});

describe('thread editing', () => {
  it('links frames, joining texts and sharing typography', () => {
    const elements = [
      frame('a', { text: '前', fontSize: 20, writingMode: 'vertical' }),
      frame('b', { text: '後', fontSize: 10, padding: 5 }),
    ];
    const linked = linkFrames(elements, 'a', 'b');
    expect(ids(linked, 'b')).toEqual(['a', 'b']);
    expect(find(linked, 'a').text).toBe('前\n後');
    expect(find(linked, 'b')).toMatchObject({ text: '', fontSize: 20, writingMode: 'vertical', padding: 5 });
    expect(find(linkFrames(elements, 'a', 'b', '後'), 'a').text).toBe('前');
  });

  it('refuses links that would loop, branch, or cross into a master page', () => {
    const pages = [page('p1'), page('m', true)];
    const elements = [
      ...abc(),
      frame('d'),
      frame('m1', { pageId: 'm' }),
      frame('locked', { locked: true }),
      frame('md', { type: 'markdown' }),
    ];
    const problem = (from: string, to: string) => linkProblem(elements, pages, from, to);
    expect(problem('c', 'd')).toBeNull();
    for (const [from, to] of [['c', 'a'], ['c', 'c'], ['a', 'd'], ['d', 'b'], ['d', 'm1'], ['d', 'locked'], ['d', 'md']]) {
      expect(problem(from, to), `${from}→${to}`).not.toBeNull();
    }
  });

  it('closes the gap and keeps the text when frames are removed', () => {
    expect(ids(removeElements(abc(), new Set(['b'])), 'a')).toEqual(['a', 'c']);
    const headless = removeElements(abc(), new Set(['a', 'b']));
    expect(headless).toHaveLength(1);
    expect(headless[0]).toMatchObject({ id: 'c', text: '本文', nextFrameId: undefined });
  });

  it('cuts a thread and detaches a single frame', () => {
    const cut = cutThreadAfter(abc(), 'a');
    expect(ids(cut, 'a')).toEqual(['a']);
    expect(ids(cut, 'c')).toEqual(['b', 'c']);

    const detached = detachFrame(abc(), 'a');
    expect(find(detached, 'a')).toMatchObject({ text: '', nextFrameId: undefined });
    expect(ids(detached, 'b')).toEqual(['b', 'c']);
    expect(find(detached, 'b').text).toBe('本文');
  });

  it('copies part of a thread as a thread of its own', () => {
    const elements = abc();
    const copies = extractForCopy(elements, ['b', 'c']);
    expect(ids(copies, 'c')).toEqual(['b', 'c']);
    expect(find(copies, 'b').text).toBe('本文');
    expect(find(elements, 'b').text).toBeUndefined();
  });

  it('routes text to the first frame and typography to all', () => {
    const changes = routeThreadChanges(abc(), [{ id: 'b', updates: { text: '新', fontSize: 9, x: 5 } }]);
    const merged = (id: string) =>
      Object.assign({}, ...changes.filter((c) => c.id === id).map((c) => c.updates));
    expect(merged('a')).toEqual({ text: '新', fontSize: 9 });
    expect(merged('b')).toEqual({ fontSize: 9, x: 5 });
    expect(merged('c')).toEqual({ fontSize: 9 });
  });

  it('repairs broken links', () => {
    const repaired = repairThreads([
      frame('a', { nextFrameId: 'b' }),
      frame('b', { nextFrameId: 'a' }),
      frame('c', { nextFrameId: 'b' }),
      frame('d', { nextFrameId: 'gone' }),
      frame('e', { nextFrameId: 'e' }),
    ]);
    expect(repaired.map((el) => el.nextFrameId)).toEqual(['b', undefined, undefined, undefined, undefined]);
    const fine = abc();
    expect(repairThreads(fine)).toBe(fine);
  });
});
