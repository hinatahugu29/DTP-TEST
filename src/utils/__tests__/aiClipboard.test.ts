import { describe, expect, it } from 'vitest';
import {
  AI_STANDALONE_GUIDE,
  diagnoseElements,
  extractJsonCandidates,
  isDtpClipboardPayload,
  parseAiClipboardText,
  prepareElementsForPage,
  serializeProjectForAi,
} from '../aiClipboard';
import type { DTPElement } from '../../types';
import type { PersistedProjectData } from '../../store/useDocumentStore';
import { useDocumentStore } from '../../store/useDocumentStore';

const sampleProject = {
  projectName: 'テスト提案書',
  preset: 'A4',
  pages: [
    { id: 'p1', name: '表紙', backgroundColor: '#ffffff' },
    { id: 'master', name: 'フッター', backgroundColor: '#ffffff', isMaster: true },
  ],
  elements: [
    {
      id: 'p1-title',
      type: 'text',
      pageId: 'p1',
      x: 56,
      y: 60,
      width: 682,
      height: 48,
      text: 'テスト見出し',
      fontSize: 26,
    },
    {
      id: 'm-page',
      type: 'text',
      pageId: 'master',
      x: 638,
      y: 1074,
      width: 100,
      height: 24,
      text: '{{page}} / {{pages}}',
    },
  ],
};

describe('aiClipboard', () => {
  it('bundles the standalone AI guide via Vite raw import', () => {
    expect(AI_STANDALONE_GUIDE).toContain('MarkPress');
    expect(AI_STANDALONE_GUIDE).toContain('projectName');
  });

  it('extracts full .dtp JSON from a chat AI reply with prose and code fences', () => {
    const aiReply = [
      '【設計メモ】',
      '- p1: ヘッダー y=36〜140',
      '',
      '以下が生成した .dtp ファイルです。',
      '```json',
      JSON.stringify(sampleProject, null, 2),
      '```',
      'この JSON を保存して読み込んでください。',
    ].join('\n');

    const res = parseAiClipboardText(aiReply);
    expect(res.kind).toBe('project');
    if (res.kind !== 'project') return;
    expect(res.data.projectName).toBe('テスト提案書');
    expect(res.stats.normalPages).toBe(1);
    expect(res.stats.masterPages).toBe(1);
    expect(res.stats.elementCount).toBe(2);
    expect(res.warnings).toEqual([]);
  });

  it('prefers the last fenced JSON block when multiple code blocks exist', () => {
    const multi = [
      '```json',
      '{ "example": true }',
      '```',
      '本番はこちら：',
      '```json',
      JSON.stringify(sampleProject),
      '```',
    ].join('\n');
    const candidates = extractJsonCandidates(multi);
    expect(candidates[0]).toContain('テスト提案書');
    const res = parseAiClipboardText(multi);
    expect(res.kind).toBe('project');
  });

  it('parses an element array snippet for partial paste', () => {
    const snippet = [
      'KPI カード 2枚です：',
      '```json',
      JSON.stringify([
        { id: 'kpi-1', type: 'html', x: 56, y: 180, width: 200, height: 100, text: '<div>A</div>' },
        { id: 'kpi-2', type: 'html', x: 280, y: 180, width: 200, height: 100, text: '<div>B</div>' },
      ]),
      '```',
    ].join('\n');

    const res = parseAiClipboardText(snippet);
    expect(res.kind).toBe('elements');
    if (res.kind !== 'elements') return;
    expect(res.elements).toHaveLength(2);
    expect(res.elements[0].rotation).toBe(0);
    expect(res.elements[0].opacity).toBe(1);
  });

  it('recognizes valid DTP clipboard payloads without triggering on plain prose', () => {
    expect(isDtpClipboardPayload('こんにちは、普通のテキストです')).toBe(false);
    expect(isDtpClipboardPayload('{ "foo": "bar" }')).toBe(false);
    expect(isDtpClipboardPayload(JSON.stringify(sampleProject))).toBe(true);
    expect(
      isDtpClipboardPayload(
        '```json\n[{"id":"e1","type":"text","x":10,"y":10,"width":100,"height":30,"text":"hi"}]\n```',
      ),
    ).toBe(true);
  });

  it('returns an error and an AI fix prompt for broken JSON', () => {
    const res = parseAiClipboardText('```json\n{ "projectName": "broken", }\n```');
    expect(res.kind).toBe('error');
    if (res.kind !== 'error') return;
    expect(res.message).toContain('JSON');
    expect(res.aiFixPrompt).toContain('エラー内容:');
  });

  it('remaps colliding IDs, groupId, and nextFrameId when preparing elements for a page', () => {
    const incoming: DTPElement[] = [
      {
        id: 'el-1',
        type: 'text',
        pageId: 'other',
        x: 50,
        y: 50,
        width: 200,
        height: 100,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        text: '本文1',
        nextFrameId: 'el-2',
        groupId: 'grp-1',
      },
      {
        id: 'el-2',
        type: 'text',
        pageId: 'other',
        x: 50,
        y: 170,
        width: 200,
        height: 100,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        text: '',
        groupId: 'grp-1',
      },
    ];

    const prepared = prepareElementsForPage(incoming, 'active-p', new Set(['el-1']));
    expect(prepared[0].id).toBe('el-1-2');
    expect(prepared[1].id).toBe('el-2');
    expect(prepared[0].pageId).toBe('active-p');
    expect(prepared[1].pageId).toBe('active-p');
    expect(prepared[0].nextFrameId).toBe('el-2');
    expect(prepared[0].groupId).toBeDefined();
    expect(prepared[0].groupId).toBe(prepared[1].groupId);
    expect(prepared[0].groupId).not.toBe('grp-1');
  });

  it('serializes a compact slim JSON for AI and round-trips cleanly', () => {
    const full: PersistedProjectData = {
      projectName: '往復テスト',
      preset: 'A4',
      isLandscape: false,
      pages: [
        { id: 'p1', name: 'P1', backgroundColor: '#ffffff' },
        { id: 'p2', name: 'P2', backgroundColor: '#ffffff' },
        { id: 'm1', name: 'M', backgroundColor: '#ffffff', isMaster: true },
      ],
      elements: [
        {
          id: 'e1',
          type: 'text',
          pageId: 'p1',
          x: 56,
          y: 56,
          width: 300,
          height: 40,
          rotation: 0,
          opacity: 1,
          locked: false,
          visible: true,
          padding: 0,
          borderRadius: 0,
          borderWidth: 0,
          borderStyle: 'none',
          backgroundColor: 'transparent',
          boxShadow: 'none',
          text: '1ページ目',
        },
        {
          id: 'e2',
          type: 'text',
          pageId: 'p2',
          x: 56,
          y: 56,
          width: 300,
          height: 40,
          rotation: 0,
          opacity: 1,
          locked: false,
          visible: true,
          text: '2ページ目',
        },
        {
          id: 'em',
          type: 'text',
          pageId: 'm1',
          x: 56,
          y: 1074,
          width: 300,
          height: 24,
          rotation: 0,
          opacity: 1,
          locked: false,
          visible: true,
          text: '{{page}} / {{pages}}',
        },
      ],
    };

    const allJson = serializeProjectForAi(full);
    expect(allJson).not.toContain('"rotation"');
    expect(allJson).not.toContain('"borderStyle"');
    expect(allJson).not.toContain('"isLandscape"');

    const roundTrip = parseAiClipboardText(allJson);
    expect(roundTrip.kind).toBe('project');
    if (roundTrip.kind === 'project') {
      expect(roundTrip.data.elements).toHaveLength(3);
    }

    const p2OnlyJson = serializeProjectForAi(full, { onlyPageId: 'p2' });
    const p2Parsed = parseAiClipboardText(p2OnlyJson);
    expect(p2Parsed.kind).toBe('project');
    if (p2Parsed.kind === 'project') {
      expect(p2Parsed.data.pages.map((p) => p.id)).toEqual(['p2', 'm1']);
      expect(p2Parsed.data.elements.map((e) => e.id)).toEqual(['e2', 'em']);
    }
  });

  it('flags out-of-bounds and overlapping text elements in diagnostics', () => {
    const warnings = diagnoseElements(
      [
        {
          id: 'a',
          type: 'text',
          pageId: 'p1',
          x: 700,
          y: 50,
          width: 200,
          height: 40,
          rotation: 0,
          opacity: 1,
          locked: false,
          visible: true,
          text: 'A',
        },
        {
          id: 'b',
          type: 'text',
          pageId: 'p1',
          x: 710,
          y: 60,
          width: 50,
          height: 40,
          rotation: 0,
          opacity: 1,
          locked: false,
          visible: true,
          text: 'B',
        },
      ],
      794,
      1123,
    );
    expect(warnings.some((w) => w.includes('はみ出しています'))).toBe(true);
    expect(warnings.some((w) => w.includes('重なっています'))).toBe(true);
  });

  it('supports appendElementsToActivePage and replaceActivePageElements with undo', () => {
    const store = useDocumentStore.getState();
    store.importProjectData({
      projectName: 'ストアテスト',
      preset: 'A4',
      isLandscape: false,
      pages: [
        { id: 'p1', name: 'P1', backgroundColor: '#ffffff' },
        { id: 'p2', name: 'P2', backgroundColor: '#ffffff' },
      ],
      elements: [
        {
          id: 'orig-1',
          type: 'text',
          pageId: 'p1',
          x: 50,
          y: 50,
          width: 200,
          height: 40,
          rotation: 0,
          opacity: 1,
          locked: false,
          visible: true,
          text: '元要素',
        },
        {
          id: 'orig-2',
          type: 'text',
          pageId: 'p2',
          x: 50,
          y: 50,
          width: 200,
          height: 40,
          rotation: 0,
          opacity: 1,
          locked: false,
          visible: true,
          text: '2ページ目要素',
        },
      ],
    });

    useDocumentStore.getState().appendElementsToActivePage([
      {
        id: 'orig-1',
        type: 'text',
        pageId: 'other',
        x: 50,
        y: 120,
        width: 200,
        height: 40,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        text: '追加要素',
      },
    ]);
    expect(useDocumentStore.getState().elements.filter((e) => e.pageId === 'p1')).toHaveLength(2);
    expect(useDocumentStore.getState().selectedElementIds).toEqual(['orig-1-2']);

    useDocumentStore.getState().replaceActivePageElements(
      [
        {
          id: 'rep-1',
          type: 'text',
          pageId: 'other',
          x: 50,
          y: 50,
          width: 200,
          height: 40,
          rotation: 0,
          opacity: 1,
          locked: false,
          visible: true,
          text: '差替要素',
        },
      ],
      '#faf8f5',
    );
    const afterReplace = useDocumentStore.getState();
    expect(afterReplace.elements.filter((e) => e.pageId === 'p1').map((e) => e.id)).toEqual([
      'rep-1',
    ]);
    expect(afterReplace.elements.filter((e) => e.pageId === 'p2').map((e) => e.id)).toEqual([
      'orig-2',
    ]);
    expect(afterReplace.pages.find((p) => p.id === 'p1')?.backgroundColor).toBe('#faf8f5');

    useDocumentStore.getState().undo();
    expect(useDocumentStore.getState().elements.filter((e) => e.pageId === 'p1')).toHaveLength(2);
  });

  it('gives repeated ids in a paste distinct new ids', () => {
    const text = (id: string, y: number) => ({ id, type: 'text', pageId: 'p1', x: 0, y, width: 100, height: 40, text: `${id}@${y}` });
    const parsed = parseAiClipboardText(JSON.stringify([text('el-1', 0), text('el-1', 100)]));
    expect(parsed.kind).toBe('elements');
    if (parsed.kind !== 'elements') return;
    const prepared = prepareElementsForPage(parsed.elements, 'active-p', new Set(['el-1']));
    const ids = prepared.map((el) => el.id);
    expect(new Set(ids).size).toBe(2);
    expect(ids).not.toContain('el-1');
    expect(prepared.map((el) => el.text)).toEqual(['el-1@0', 'el-1@100']);
  });
});
