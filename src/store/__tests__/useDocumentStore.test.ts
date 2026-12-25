import { beforeEach, describe, expect, it } from 'vitest';
import { nextPageNumber, resetUpdateBurstForTest, useDocumentStore } from '../useDocumentStore';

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
});
