import { beforeEach, describe, expect, it } from 'vitest';
import { nextPageNumber, resetUpdateBurstForTest, useDocumentStore } from '../useDocumentStore';
import { TEMPLATES } from '../../utils/templates';

describe('useDocumentStore', () => {
  beforeEach(() => {
    resetUpdateBurstForTest();
    useDocumentStore.setState({
      projectName: 'テスト',
      preset: 'A4',
      isLandscape: false,
      pages: [{ id: 'page-1', name: 'ページ 1', backgroundColor: '#ffffff' }],
      elements: [],
      variables: {},
      showVariablePreview: true,
      selectedElementIds: [],
      activePageId: 'page-1',
      copiedElements: [],
      past: [],
      future: [],
      hydrated: true,
    });
  });

  it('adds, updates in batch, groups, ungroups, and supports undo/redo', () => {
    const store = useDocumentStore.getState();
    const el1 = store.addElement('text');
    const el2 = store.addElement('shape', { shapeType: 'rectangle' });

    expect(useDocumentStore.getState().elements).toHaveLength(2);
    expect(useDocumentStore.getState().past).toHaveLength(2);

    // Batch update both elements
    resetUpdateBurstForTest();
    useDocumentStore.getState().updateElements([
      { id: el1.id, updates: { x: 100 } },
      { id: el2.id, updates: { x: 200 } },
    ]);
    const afterBatch = useDocumentStore.getState().elements;
    expect(afterBatch.find((e) => e.id === el1.id)?.x).toBe(100);
    expect(afterBatch.find((e) => e.id === el2.id)?.x).toBe(200);

    // Group & ungroup
    useDocumentStore.getState().setSelectedElementIds([el1.id, el2.id]);
    useDocumentStore.getState().groupElements();
    const grouped = useDocumentStore.getState().elements;
    expect(grouped[0].groupId).toBeDefined();
    expect(grouped[0].groupId).toBe(grouped[1].groupId);

    useDocumentStore.getState().ungroupElements();
    expect(useDocumentStore.getState().elements[0].groupId).toBeUndefined();

    // Undo restores grouping
    useDocumentStore.getState().undo();
    expect(useDocumentStore.getState().elements[0].groupId).toBeDefined();

    // Redo ungroups again
    useDocumentStore.getState().redo();
    expect(useDocumentStore.getState().elements[0].groupId).toBeUndefined();
  });

  it('adds, duplicates, and deletes pages while preserving non-colliding page numbers', () => {
    expect(
      nextPageNumber(
        [
          { id: '1', name: 'ページ 1', backgroundColor: '#fff' },
          { id: '3', name: 'ページ 3', backgroundColor: '#fff' },
        ],
        /^ページ (\d+)$/,
      ),
    ).toBe(4);

    useDocumentStore.getState().addPage();
    expect(useDocumentStore.getState().pages).toHaveLength(2);
    const secondPageId = useDocumentStore.getState().pages[1].id;

    useDocumentStore.getState().addElement('text');
    useDocumentStore.getState().duplicatePage(secondPageId);
    expect(useDocumentStore.getState().pages).toHaveLength(3);
    expect(useDocumentStore.getState().elements).toHaveLength(2);

    useDocumentStore.getState().deletePage(secondPageId);
    expect(useDocumentStore.getState().pages).toHaveLength(2);
    expect(useDocumentStore.getState().elements).toHaveLength(1);
  });

  it('copies and pastes with cascade offset when overlapping on the same page', () => {
    const el = useDocumentStore.getState().addElement('text');
    useDocumentStore.getState().setSelectedElementIds([el.id]);
    useDocumentStore.getState().copySelected();
    useDocumentStore.getState().pasteCopied();

    const els = useDocumentStore.getState().elements;
    expect(els).toHaveLength(2);
    expect(els[1].x).toBe(els[0].x + 30);
    expect(els[1].y).toBe(els[0].y + 30);
  });

  it('sets, renames, deletes custom document variables with undo/redo support', () => {
    useDocumentStore.getState().setVariable('author', '山田太郎');
    expect(useDocumentStore.getState().variables).toEqual({ author: '山田太郎' });

    resetUpdateBurstForTest();
    useDocumentStore.getState().renameVariable('author', 'writer');
    expect(useDocumentStore.getState().variables).toEqual({ writer: '山田太郎' });

    useDocumentStore.getState().deleteVariable('writer');
    expect(useDocumentStore.getState().variables).toEqual({});

    useDocumentStore.getState().undo();
    expect(useDocumentStore.getState().variables).toEqual({ writer: '山田太郎' });

    useDocumentStore.getState().undo();
    expect(useDocumentStore.getState().variables).toEqual({ author: '山田太郎' });
  });

  it('records an edit made right after undo as its own step and clears redo', () => {
    const el = useDocumentStore.getState().addElement('text');
    const originalX = el.x;
    useDocumentStore.getState().updateElement(el.id, { x: 500 });
    useDocumentStore.getState().undo();
    expect(useDocumentStore.getState().elements[0].x).toBe(originalX);

    useDocumentStore.getState().updateElement(el.id, { x: 600 });
    expect(useDocumentStore.getState().future).toHaveLength(0);
    useDocumentStore.getState().undo();
    expect(useDocumentStore.getState().elements[0].x).toBe(originalX);
  });

  it('does not merge an edit into the gesture before a discrete action', () => {
    const el = useDocumentStore.getState().addElement('text');
    useDocumentStore.getState().updateElement(el.id, { x: 500 });
    useDocumentStore.getState().addElement('shape');
    useDocumentStore.getState().updateElement(el.id, { x: 600 });
    useDocumentStore.getState().undo();
    expect(useDocumentStore.getState().elements).toHaveLength(2);
    expect(useDocumentStore.getState().elements[0].x).toBe(500);
  });

  it('activates a normal page, not the master, when loading a template', () => {
    useDocumentStore.getState().loadTemplate('マスター機能付・企画提案書');
    const { pages, activePageId } = useDocumentStore.getState();
    expect(pages.some((p) => p.isMaster)).toBe(true);
    expect(pages.find((p) => p.id === activePageId)?.isMaster).toBeFalsy();
  });

  it('never deletes the last normal page', () => {
    useDocumentStore.getState().addMasterPage();
    useDocumentStore.getState().deletePage('page-1');
    expect(useDocumentStore.getState().pages.some((p) => p.id === 'page-1')).toBe(true);
  });

  it('loads the elements of every page of every template, without duplicate ids', () => {
    for (const template of TEMPLATES) {
      useDocumentStore.getState().loadTemplate(template.name);
      const { pages, elements } = useDocumentStore.getState();
      for (const page of pages) {
        expect(elements.some((el) => el.pageId === page.id), `${template.name} / ${page.name}`).toBe(true);
      }
      expect(new Set(elements.map((el) => el.id)).size).toBe(elements.length);
    }
  });

  it('keeps locked elements when deleting a selection', () => {
    const locked = useDocumentStore.getState().addElement('text');
    useDocumentStore.getState().toggleLock(locked.id);
    useDocumentStore.getState().addElement('text');
    useDocumentStore.getState().selectAllOnActivePage();
    useDocumentStore.getState().deleteElements(useDocumentStore.getState().selectedElementIds);
    const state = useDocumentStore.getState();
    expect(state.elements.map((el) => el.id)).toEqual([locked.id]);
    expect(state.selectedElementIds).toEqual([locked.id]);
  });

  it('moves pages past master pages and stops at the ends', () => {
    useDocumentStore.getState().addMasterPage();
    useDocumentStore.getState().addPage();
    const second = useDocumentStore.getState().pages[2].id;
    const order = () => useDocumentStore.getState().pages.filter((p) => !p.isMaster).map((p) => p.id);
    useDocumentStore.getState().movePage(second, 'up');
    expect(order()).toEqual([second, 'page-1']);
    const steps = useDocumentStore.getState().past.length;
    useDocumentStore.getState().movePage(second, 'up');
    expect(useDocumentStore.getState().past).toHaveLength(steps);
    useDocumentStore.getState().undo();
    expect(order()).toEqual(['page-1', second]);
  });

  it('renames a variable together with its references, refusing collisions', () => {
    const store = useDocumentStore.getState();
    store.setVariables({ author: 'A', title: 'T' });
    const el = store.addElement('text');
    store.updateElement(el.id, { text: '{{author}} {{ author | 不明 }} {{title}}' });
    store.renameVariable('author', 'title');
    expect(useDocumentStore.getState().variables).toEqual({ author: 'A', title: 'T' });
    store.renameVariable('author', 'writer');
    expect(useDocumentStore.getState().variables).toEqual({ writer: 'A', title: 'T' });
    expect(useDocumentStore.getState().elements[0].text).toBe('{{writer}} {{writer | 不明}} {{title}}');
  });

  it('updates every element of a style but keeps individual changes', () => {
    const store = useDocumentStore.getState();
    const [a, b, c] = [store.addElement('text'), store.addElement('text'), store.addElement('text')];
    store.applyTextStyle('style-h1', [a.id, b.id, c.id]);
    store.updateElement(b.id, { color: '#ff0000' });
    store.updateElement(a.id, { color: '#00ff00', fontSize: 40 });
    store.redefineTextStyle('style-h1', a.id);
    const els = useDocumentStore.getState().elements;
    expect(els.map((el) => [el.fontSize, el.color])).toEqual([
      [40, '#00ff00'],
      [40, '#ff0000'],
      [40, '#00ff00'],
    ]);
    useDocumentStore.getState().undo();
    const undone = useDocumentStore.getState();
    expect(undone.elements[2].fontSize).toBe(28);
    expect(undone.textStyles[0].props.fontSize).toBe(28);
  });

  it('never puts merge records into an imported project', () => {
    const store = useDocumentStore.getState();
    store.setMergeData({ fileName: 'a.csv', columns: ['n'], records: [{ n: '1' }, { n: '2' }] });
    store.setMergePreviewIndex(5);
    expect(useDocumentStore.getState().mergePreviewIndex).toBe(1);
    store.importProjectData({ ...store.getPersistableData() });
    expect(useDocumentStore.getState().mergeData).toBeNull();
  });

  it('keeps threads intact through page copies, paste, deletion and undo', () => {
    const get = useDocumentStore.getState;
    const first = get().addElement('text');
    get().updateElement(first.id, { text: '長い本文' });
    get().continueOnNextPage(first.id);
    expect(get().pages).toHaveLength(2);
    const [head, tail] = get().elements;
    expect(head.nextFrameId).toBe(tail.id);
    expect(tail).toMatchObject({ pageId: get().pages[1].id, text: '' });

    // Copying the second page alone gives an independent text.
    get().duplicatePage(tail.pageId);
    const copy = get().elements[2];
    expect(copy).toMatchObject({ text: '長い本文', nextFrameId: undefined });
    get().undo();

    get().setSelectedElementIds([head.id, tail.id]);
    get().copySelected();
    get().pasteCopied();
    const [, , pastedHead, pastedTail] = get().elements;
    expect(pastedHead.nextFrameId).toBe(pastedTail.id);
    get().undo();

    get().deletePage(head.pageId);
    expect(get().elements).toHaveLength(1);
    expect(get().elements[0]).toMatchObject({ id: tail.id, text: '長い本文' });
    get().undo();
    expect(get().elements[0].nextFrameId).toBe(tail.id);

    get().applyTextStyle('style-h1', [tail.id]);
    expect(get().elements.map((el) => el.styleId)).toEqual(['style-h1', 'style-h1']);
  });

  it('brings back the name and print settings when undoing a new document', () => {
    const get = () => useDocumentStore.getState();
    get().importProjectData({
      projectName: '港町だより',
      preset: 'A4',
      isLandscape: false,
      pages: [{ id: 'p1', name: '表紙', backgroundColor: '#ffffff' }],
      elements: [],
      variables: {},
      printSettings: { bleedMm: 3, cropMarks: true },
    });
    get().clearProject();
    expect(get().printSettings).toEqual({ bleedMm: 0, cropMarks: false });

    get().undo();
    expect(get().projectName).toBe('港町だより');
    expect(get().printSettings).toEqual({ bleedMm: 3, cropMarks: true });

    get().redo();
    expect(get().projectName).toBe('新規デザイン');
    expect(get().printSettings).toEqual({ bleedMm: 0, cropMarks: false });
  });

  it('records print setting changes as their own undo step', () => {
    const get = () => useDocumentStore.getState();
    get().setPrintSettings({ bleedMm: 0, cropMarks: false });
    resetUpdateBurstForTest();
    get().setPrintSettings({ bleedMm: 3 });
    get().undo();
    expect(get().printSettings.bleedMm).toBe(0);
  });

  it('repairs repeated element ids in an autosaved document', () => {
    const el = { id: 'dup', type: 'text' as const, pageId: 'page-1', x: 0, y: 0, width: 10, height: 10, rotation: 0, opacity: 1, locked: false, visible: true };
    useDocumentStore.getState().hydrateProject({
      projectName: 'A', preset: 'A4', isLandscape: false,
      pages: [{ id: 'page-1', name: 'ページ 1', backgroundColor: '#ffffff' }],
      elements: [el, { ...el, y: 50 }],
    });
    expect(useDocumentStore.getState().elements.map((e) => e.id)).toEqual(['dup', 'dup-2']);
  });
});
