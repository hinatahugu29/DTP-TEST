import { create } from 'zustand';
import {
  DocumentVariables,
  DTPElement,
  ElementType,
  MergeData,
  Page,
  PagePreset,
  PrintSettings,
  ShapeType,
  TextStyle,
} from '../types';
import { createDefaultElement } from '../registry/elementRegistry';
import { getPageDimensions } from '../utils/geometry';
import { TEMPLATES } from '../utils/templates';
import { UserTemplate } from '../utils/projectStorage';
import { renameVariableTokens } from '../utils/variables';
import { DEFAULT_PRINT_SETTINGS } from '../utils/printLayout';
import {
  applyStyle,
  captureStyleProps,
  DEFAULT_TEXT_STYLES,
  followStyleChange,
  supportsTextStyle,
} from '../utils/textStyles';

export interface HistorySnapshot {
  preset: PagePreset;
  isLandscape: boolean;
  pages: Page[];
  elements: DTPElement[];
  variables: DocumentVariables;
  textStyles: TextStyle[];
}

export interface PersistedProjectData {
  projectName: string;
  preset: PagePreset;
  isLandscape: boolean;
  pages: Page[];
  elements: DTPElement[];
  variables?: DocumentVariables;
  textStyles?: TextStyle[];
  printSettings?: PrintSettings;
  /** Kept in this machine's autosave only, never in exported files. */
  mergeData?: MergeData | null;
  showMarginGuides?: boolean;
  marginSize?: number;
  showGridBackground?: boolean;
  colorSwatches?: string[];
  updatedAt?: string;
}

export const DEFAULT_COLOR_SWATCHES = [
  '#000000',
  '#ffffff',
  '#1e293b',
  '#475569',
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#ec4899',
];

const MAX_HISTORY = 50;

// State is only ever updated immutably, so a snapshot can share references with
// the live document. Deep-copying here would duplicate every embedded base64
// image on each history entry.
const takeSnapshot = (state: HistorySnapshot): HistorySnapshot => ({
  preset: state.preset,
  isLandscape: state.isLandscape,
  pages: state.pages,
  elements: state.elements,
  variables: state.variables,
  textStyles: state.textStyles,
});

/** Page to activate when a document is (re)loaded: master pages come last. */
const firstPageId = (pages: Page[]): string =>
  (pages.find((p) => !p.isMaster) ?? pages[0])?.id ?? 'page-1';

/**
 * Next unused number for an auto-generated page name (e.g. "ページ 3"),
 * based on the highest number actually present rather than a plain count.
 */
export const nextPageNumber = (existingPages: Page[], pattern: RegExp): number => {
  const maxExisting = existingPages.reduce((max, p) => {
    const match = p.name.match(pattern);
    const n = match ? parseInt(match[1], 10) : 0;
    return Number.isFinite(n) ? Math.max(max, n) : max;
  }, 0);
  return maxExisting + 1;
};

// Burst grouping for rapid continuous edits (dragging, sliders, typing).
let updateBurstActive = false;
let updateBurstTimer: ReturnType<typeof setTimeout> | null = null;

const endUpdateBurst = () => {
  updateBurstActive = false;
  if (updateBurstTimer) {
    clearTimeout(updateBurstTimer);
    updateBurstTimer = null;
  }
};

export const resetUpdateBurstForTest = endUpdateBurst;

export interface DocumentState {
  // Core document
  projectName: string;
  preset: PagePreset;
  isLandscape: boolean;
  pages: Page[];
  elements: DTPElement[];
  variables: DocumentVariables;
  showVariablePreview: boolean;
  textStyles: TextStyle[];
  printSettings: PrintSettings;
  mergeData: MergeData | null;
  /** Record shown in the editor while merge data is loaded. */
  mergePreviewIndex: number;

  // Editor / Selection
  selectedElementIds: string[];
  activePageId: string;
  copiedElements: DTPElement[];
  zoom: number;
  snapToGrid: boolean;

  // Assistant settings
  showMarginGuides: boolean;
  marginSize: number; // in mm
  showGridBackground: boolean;
  colorSwatches: string[];

  // History
  past: HistorySnapshot[];
  future: HistorySnapshot[];

  // Hydration flag (so autosave doesn't overwrite stored project before initial load)
  hydrated: boolean;

  // Actions — Document / UI setters
  hydrateProject: (data: PersistedProjectData) => void;
  markHydrated: () => void;
  setProjectName: (name: string) => void;
  setPreset: (preset: PagePreset) => void;
  setIsLandscape: (isLandscape: boolean) => void;
  setZoom: (zoom: number | ((prev: number) => number)) => void;
  setSnapToGrid: (snap: boolean) => void;
  setActivePageId: (pageId: string) => void;
  setSelectedElementIds: (ids: string[]) => void;
  setShowMarginGuides: (show: boolean) => void;
  setMarginSize: (size: number) => void;
  setShowGridBackground: (show: boolean) => void;
  setColorSwatches: (swatches: string[]) => void;

  // Actions — Document Variables
  setVariable: (key: string, value: string) => void;
  renameVariable: (oldKey: string, newKey: string) => void;
  deleteVariable: (key: string) => void;
  setVariables: (variables: DocumentVariables) => void;
  setShowVariablePreview: (show: boolean) => void;

  // Actions — Text styles
  applyTextStyle: (styleId: string | null, elementIds: string[]) => void;
  createTextStyle: (name: string, elementId: string) => void;
  redefineTextStyle: (styleId: string, elementId: string) => void;
  renameTextStyle: (styleId: string, name: string) => void;
  deleteTextStyle: (styleId: string) => void;

  // Actions — Output
  setPrintSettings: (settings: Partial<PrintSettings>) => void;
  setMergeData: (data: MergeData | null) => void;
  setMergePreviewIndex: (index: number) => void;

  // Actions — Elements
  addElement: (type: ElementType, options?: { shapeType?: ShapeType }) => DTPElement;
  insertElement: (element: DTPElement) => void;
  updateElement: (id: string, updates: Partial<DTPElement>) => void;
  updateElements: (changes: { id: string; updates: Partial<DTPElement> }[]) => void;
  deleteElements: (ids: string[]) => void;
  reorderElement: (id: string, direction: 'up' | 'down' | 'top' | 'bottom') => void;
  toggleLock: (id: string) => void;
  toggleVisibility: (id: string) => void;
  groupElements: () => void;
  ungroupElements: () => void;
  copySelected: () => void;
  pasteCopied: () => void;
  duplicateSelected: () => void;
  selectAllOnActivePage: () => void;

  // Actions — Pages
  addPage: () => void;
  addMasterPage: () => void;
  deletePage: (pageId: string) => void;
  duplicatePage: (pageId: string) => void;
  updatePage: (id: string, updates: Partial<Page>) => void;
  movePage: (pageId: string, direction: 'up' | 'down') => void;

  // Actions — Templates & Project Lifecycle
  loadTemplate: (templateName: string) => void;
  loadUserTemplate: (template: UserTemplate) => void;
  importProjectData: (data: PersistedProjectData) => void;
  clearProject: () => void;

  // Actions — History
  undo: () => void;
  redo: () => void;

  // Helper — Snapshot for persistence
  getPersistableData: () => PersistedProjectData;
}

const pushHistory = (state: DocumentState): Pick<DocumentState, 'past' | 'future'> => {
  // A discrete action closes any running burst, so an edit made right after it
  // gets its own undo step instead of being merged into the earlier gesture.
  endUpdateBurst();
  return {
    past: [...state.past.slice(-(MAX_HISTORY - 1)), takeSnapshot(state)],
    future: [],
  };
};

const beginBurstHistory = (state: DocumentState): Partial<DocumentState> => {
  let historyPatch: Partial<DocumentState> = {};
  if (!updateBurstActive) {
    historyPatch = pushHistory(state);
    updateBurstActive = true;
  }
  if (updateBurstTimer) clearTimeout(updateBurstTimer);
  updateBurstTimer = setTimeout(() => {
    updateBurstActive = false;
    updateBurstTimer = null;
  }, 600);
  return historyPatch;
};

export const useDocumentStore = create<DocumentState>((set, get) => ({
  projectName: '山田太郎の学術CV',
  preset: 'A4',
  isLandscape: false,
  pages: [{ id: 'page-1', name: 'ページ 1', backgroundColor: '#ffffff' }],
  elements: [],
  variables: {},
  showVariablePreview: true,
  textStyles: DEFAULT_TEXT_STYLES,
  printSettings: DEFAULT_PRINT_SETTINGS,
  mergeData: null,
  mergePreviewIndex: 0,

  selectedElementIds: [],
  activePageId: 'page-1',
  copiedElements: [],
  zoom: 0.85,
  snapToGrid: true,

  showMarginGuides: true,
  marginSize: 15,
  showGridBackground: false,
  colorSwatches: [...DEFAULT_COLOR_SWATCHES],

  past: [],
  future: [],
  hydrated: false,

  hydrateProject: (data) =>
    set({
      projectName: data.projectName || '山田太郎の学術CV',
      preset: data.preset || 'A4',
      isLandscape: data.isLandscape ?? false,
      pages: data.pages?.length ? data.pages : [{ id: 'page-1', name: 'ページ 1', backgroundColor: '#ffffff' }],
      elements: data.elements || [],
      variables: data.variables ? { ...data.variables } : {},
      textStyles: data.textStyles ?? DEFAULT_TEXT_STYLES,
      printSettings: { ...DEFAULT_PRINT_SETTINGS, ...data.printSettings },
      mergeData: data.mergeData ?? null,
      mergePreviewIndex: 0,
      activePageId: firstPageId(data.pages ?? []),
      selectedElementIds: [],
      showMarginGuides: data.showMarginGuides ?? true,
      marginSize: data.marginSize ?? 15,
      showGridBackground: data.showGridBackground ?? false,
      colorSwatches: data.colorSwatches ?? [...DEFAULT_COLOR_SWATCHES],
      hydrated: true,
    }),

  markHydrated: () => set({ hydrated: true }),

  setProjectName: (projectName) => set({ projectName }),

  setPreset: (preset) =>
    set((state) => ({
      ...pushHistory(state),
      preset,
    })),

  setIsLandscape: (isLandscape) =>
    set((state) => ({
      ...pushHistory(state),
      isLandscape,
    })),

  setZoom: (zoom) =>
    set((state) => ({
      zoom: typeof zoom === 'function' ? zoom(state.zoom) : zoom,
    })),

  setSnapToGrid: (snapToGrid) => set({ snapToGrid }),
  setActivePageId: (activePageId) => set({ activePageId }),
  setSelectedElementIds: (selectedElementIds) => set({ selectedElementIds }),
  setShowMarginGuides: (showMarginGuides) => set({ showMarginGuides }),
  setMarginSize: (marginSize) => set({ marginSize }),
  setShowGridBackground: (showGridBackground) => set({ showGridBackground }),
  setColorSwatches: (colorSwatches) => set({ colorSwatches }),

  setVariable: (key, value) => {
    const trimmed = key.trim();
    if (!trimmed) return;
    set((state) => ({
      ...beginBurstHistory(state),
      variables: { ...state.variables, [trimmed]: value },
    }));
  },

  renameVariable: (oldKey, newKey) => {
    const trimmed = newKey.trim();
    if (!trimmed || oldKey === trimmed) return;
    set((state) => {
      if (!Object.hasOwn(state.variables, oldKey)) return state;
      // Renaming onto an existing key would silently drop that variable.
      if (Object.hasOwn(state.variables, trimmed)) return state;
      const next: DocumentVariables = {};
      for (const [k, v] of Object.entries(state.variables)) {
        next[k === oldKey ? trimmed : k] = v;
      }
      const rename = (value: string | undefined) =>
        value && renameVariableTokens(value, oldKey, trimmed);
      return {
        ...pushHistory(state),
        variables: next,
        elements: state.elements.map((el) => {
          const text = rename(el.text);
          const imageUrl = rename(el.imageUrl);
          return text === el.text && imageUrl === el.imageUrl ? el : { ...el, text, imageUrl };
        }),
      };
    });
  },

  deleteVariable: (key) =>
    set((state) => {
      if (!Object.prototype.hasOwnProperty.call(state.variables, key)) return state;
      const next = { ...state.variables };
      delete next[key];
      return {
        ...pushHistory(state),
        variables: next,
      };
    }),

  setVariables: (variables) =>
    set((state) => ({
      ...pushHistory(state),
      variables: { ...variables },
    })),

  setShowVariablePreview: (showVariablePreview) => set({ showVariablePreview }),

  applyTextStyle: (styleId, elementIds) =>
    set((state) => {
      const style = state.textStyles.find((s) => s.id === styleId);
      if (styleId !== null && !style) return state;
      const isTarget = (el: DTPElement) =>
        elementIds.includes(el.id) && !el.locked && supportsTextStyle(el);
      if (!state.elements.some(isTarget)) return state;
      return {
        ...pushHistory(state),
        elements: state.elements.map((el) => {
          if (!isTarget(el)) return el;
          return style ? applyStyle(el, style) : { ...el, styleId: undefined };
        }),
      };
    }),

  createTextStyle: (name, elementId) =>
    set((state) => {
      const source = state.elements.find((el) => el.id === elementId);
      const trimmed = name.trim();
      if (!source || !trimmed) return state;
      const id = `style-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      return {
        ...pushHistory(state),
        textStyles: [...state.textStyles, { id, name: trimmed, props: captureStyleProps(source) }],
        elements: state.elements.map((el) => (el.id === elementId ? { ...el, styleId: id } : el)),
      };
    }),

  // Locked elements follow their style too: the lock guards an element against
  // being edited directly, and one left behind would no longer match the rest.
  redefineTextStyle: (styleId, elementId) =>
    set((state) => {
      const style = state.textStyles.find((s) => s.id === styleId);
      const source = state.elements.find((el) => el.id === elementId);
      if (!style || !source) return state;
      const props = captureStyleProps(source);
      return {
        ...pushHistory(state),
        textStyles: state.textStyles.map((s) => (s.id === styleId ? { ...s, props } : s)),
        elements: state.elements.map((el) =>
          el.styleId === styleId && el.id !== elementId
            ? followStyleChange(el, style.props, props)
            : el,
        ),
      };
    }),

  renameTextStyle: (styleId, name) =>
    set((state) => {
      const trimmed = name.trim();
      if (!trimmed || !state.textStyles.some((s) => s.id === styleId && s.name !== trimmed)) {
        return state;
      }
      return {
        ...pushHistory(state),
        textStyles: state.textStyles.map((s) => (s.id === styleId ? { ...s, name: trimmed } : s)),
      };
    }),

  deleteTextStyle: (styleId) =>
    set((state) => ({
      ...pushHistory(state),
      textStyles: state.textStyles.filter((s) => s.id !== styleId),
      elements: state.elements.map((el) =>
        el.styleId === styleId ? { ...el, styleId: undefined } : el,
      ),
    })),

  setPrintSettings: (settings) =>
    set((state) => ({ printSettings: { ...state.printSettings, ...settings } })),

  setMergeData: (mergeData) => set({ mergeData, mergePreviewIndex: 0 }),

  setMergePreviewIndex: (index) =>
    set((state) => ({
      mergePreviewIndex: Math.max(0, Math.min((state.mergeData?.records.length ?? 1) - 1, index)),
    })),

  addElement: (type, options) => {
    const state = get();
    const { width: pageWidth, height: pageHeight } = getPageDimensions(state.preset, state.isLandscape);
    const newElement = createDefaultElement({
      type,
      pageId: state.activePageId,
      pageWidth,
      pageHeight,
      snapToGrid: state.snapToGrid,
      shapeType: options?.shapeType,
    });
    set({
      ...pushHistory(state),
      elements: [...state.elements, newElement],
      selectedElementIds: [newElement.id],
    });
    return newElement;
  },

  insertElement: (element) =>
    set((state) => ({
      ...pushHistory(state),
      elements: [...state.elements, element],
      selectedElementIds: [element.id],
    })),

  updateElement: (id, updates) =>
    set((state) => ({
      ...beginBurstHistory(state),
      elements: state.elements.map((el) => (el.id === id ? { ...el, ...updates } : el)),
    })),

  updateElements: (changes) => {
    if (changes.length === 0) return;
    set((state) => {
      const byId = new Map(changes.map((c) => [c.id, c.updates]));
      return {
        ...beginBurstHistory(state),
        elements: state.elements.map((el) => (byId.has(el.id) ? { ...el, ...byId.get(el.id) } : el)),
      };
    });
  },

  deleteElements: (ids) =>
    set((state) => {
      // Locked elements survive, so select-all + Delete can't wipe them.
      const doomed = new Set(
        state.elements.filter((el) => ids.includes(el.id) && !el.locked).map((el) => el.id),
      );
      if (doomed.size === 0) return state;
      return {
        ...pushHistory(state),
        elements: state.elements.filter((el) => !doomed.has(el.id)),
        selectedElementIds: state.selectedElementIds.filter((id) => !doomed.has(id)),
      };
    }),

  reorderElement: (id, direction) =>
    set((state) => {
      const pageEls = state.elements.filter((el) => el.pageId === state.activePageId);
      const otherEls = state.elements.filter((el) => el.pageId !== state.activePageId);
      const idx = pageEls.findIndex((el) => el.id === id);
      if (idx === -1) return state;

      const item = pageEls[idx];
      const newPageEls = [...pageEls];
      newPageEls.splice(idx, 1);

      if (direction === 'top') {
        newPageEls.push(item);
      } else if (direction === 'bottom') {
        newPageEls.unshift(item);
      } else if (direction === 'up') {
        newPageEls.splice(Math.min(newPageEls.length, idx + 1), 0, item);
      } else if (direction === 'down') {
        newPageEls.splice(Math.max(0, idx - 1), 0, item);
      }

      return {
        ...pushHistory(state),
        elements: [...otherEls, ...newPageEls],
      };
    }),

  toggleLock: (id) =>
    set((state) => ({
      ...pushHistory(state),
      elements: state.elements.map((el) => (el.id === id ? { ...el, locked: !el.locked } : el)),
    })),

  toggleVisibility: (id) =>
    set((state) => ({
      ...pushHistory(state),
      elements: state.elements.map((el) => (el.id === id ? { ...el, visible: !el.visible } : el)),
    })),

  groupElements: () =>
    set((state) => {
      if (state.selectedElementIds.length < 2) return state;
      const groupId = `group-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      return {
        ...pushHistory(state),
        elements: state.elements.map((el) =>
          state.selectedElementIds.includes(el.id) ? { ...el, groupId } : el,
        ),
      };
    }),

  ungroupElements: () =>
    set((state) => {
      const groupIds = new Set(
        state.elements
          .filter((el) => state.selectedElementIds.includes(el.id) && el.groupId)
          .map((el) => el.groupId),
      );
      if (groupIds.size === 0) return state;
      return {
        ...pushHistory(state),
        elements: state.elements.map((el) =>
          el.groupId && groupIds.has(el.groupId) ? { ...el, groupId: undefined } : el,
        ),
      };
    }),

  copySelected: () =>
    set((state) => {
      const sources = state.elements.filter((el) => state.selectedElementIds.includes(el.id));
      return sources.length > 0 ? { copiedElements: sources } : state;
    }),

  pasteCopied: () =>
    set((state) => {
      if (state.copiedElements.length === 0) return state;
      const occupied = new Set(
        state.elements.filter((el) => el.pageId === state.activePageId).map((el) => `${el.x},${el.y}`),
      );
      const step = state.snapToGrid ? 30 : 25;
      let offset = 0;
      for (let n = 0; n < 20; n++) {
        if (!state.copiedElements.some((el) => occupied.has(`${el.x + offset},${el.y + offset}`))) break;
        offset += step;
      }

      const groupIdMap = new Map<string, string>();
      const pastedElements: DTPElement[] = state.copiedElements.map((copied) => {
        let newGroupId: string | undefined;
        if (copied.groupId) {
          if (!groupIdMap.has(copied.groupId)) {
            groupIdMap.set(copied.groupId, `group-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`);
          }
          newGroupId = groupIdMap.get(copied.groupId);
        }
        return {
          ...copied,
          id: `el-cloned-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          pageId: state.activePageId,
          groupId: newGroupId,
          x: copied.x + offset,
          y: copied.y + offset,
        };
      });

      return {
        ...pushHistory(state),
        elements: [...state.elements, ...pastedElements],
        selectedElementIds: pastedElements.map((el) => el.id),
      };
    }),

  duplicateSelected: () =>
    set((state) => {
      if (state.selectedElementIds.length === 0) return state;
      const sources = state.elements.filter((el) => state.selectedElementIds.includes(el.id));
      const dupGroupIdMap = new Map<string, string>();
      const dupOffset = state.snapToGrid ? 30 : 20;

      const duplicated: DTPElement[] = sources.map((src) => {
        let newGroupId: string | undefined;
        if (src.groupId) {
          if (!dupGroupIdMap.has(src.groupId)) {
            dupGroupIdMap.set(src.groupId, `group-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`);
          }
          newGroupId = dupGroupIdMap.get(src.groupId);
        }
        return {
          ...src,
          id: `el-cloned-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          groupId: newGroupId,
          x: src.x + dupOffset,
          y: src.y + dupOffset,
        };
      });

      return {
        ...pushHistory(state),
        elements: [...state.elements, ...duplicated],
        selectedElementIds: duplicated.map((el) => el.id),
      };
    }),

  selectAllOnActivePage: () =>
    set((state) => ({
      selectedElementIds: state.elements
        .filter((el) => el.pageId === state.activePageId && el.visible)
        .map((el) => el.id),
    })),

  addPage: () =>
    set((state) => {
      const newPageId = `page-${Date.now()}`;
      const nextNumber = nextPageNumber(
        state.pages.filter((p) => !p.isMaster),
        /^ページ (\d+)$/,
      );
      return {
        ...pushHistory(state),
        pages: [
          ...state.pages,
          { id: newPageId, name: `ページ ${nextNumber}`, backgroundColor: '#ffffff', isMaster: false },
        ],
        activePageId: newPageId,
      };
    }),

  addMasterPage: () =>
    set((state) => {
      const newPageId = `master-${Date.now()}`;
      const nextNumber = nextPageNumber(
        state.pages.filter((p) => p.isMaster),
        /^マスターページ (\d+)$/,
      );
      return {
        ...pushHistory(state),
        pages: [
          ...state.pages,
          { id: newPageId, name: `マスターページ ${nextNumber}`, backgroundColor: '#ffffff', isMaster: true },
        ],
        activePageId: newPageId,
      };
    }),

  deletePage: (pageId) =>
    set((state) => {
      const newPages = state.pages.filter((p) => p.id !== pageId);
      // At least one normal page must remain; a document of only master pages
      // has nothing to print or export.
      if (!newPages.some((p) => !p.isMaster)) return state;
      const newElements = state.elements.filter((el) => el.pageId !== pageId);
      return {
        ...pushHistory(state),
        pages: newPages,
        elements: newElements,
        activePageId: state.activePageId === pageId ? firstPageId(newPages) : state.activePageId,
        selectedElementIds: [],
      };
    }),

  duplicatePage: (pageId) =>
    set((state) => {
      const sourcePage = state.pages.find((p) => p.id === pageId);
      if (!sourcePage) return state;

      const newPageId = `page-cloned-${Date.now()}`;
      const newPage: Page = {
        ...sourcePage,
        id: newPageId,
        name: `${sourcePage.name} (コピー)`,
      };

      const pageElements = state.elements.filter((el) => el.pageId === pageId);
      const groupIdMap = new Map<string, string>();
      const clonedElements: DTPElement[] = pageElements.map((el) => {
        let newGroupId: string | undefined;
        if (el.groupId) {
          if (!groupIdMap.has(el.groupId)) {
            groupIdMap.set(el.groupId, `group-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`);
          }
          newGroupId = groupIdMap.get(el.groupId);
        }
        return {
          ...el,
          id: `el-cloned-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          pageId: newPageId,
          groupId: newGroupId,
        };
      });

      const pageIndex = state.pages.findIndex((p) => p.id === pageId);
      const newPages = [...state.pages];
      newPages.splice(pageIndex + 1, 0, newPage);

      return {
        ...pushHistory(state),
        pages: newPages,
        elements: [...state.elements, ...clonedElements],
        activePageId: newPageId,
      };
    }),

  updatePage: (id, updates) =>
    set((state) => ({
      ...beginBurstHistory(state),
      pages: state.pages.map((p) => (p.id === id ? { ...p, ...updates } : p)),
    })),

  movePage: (pageId, direction) =>
    set((state) => {
      // Swap with the neighbouring normal page; master pages may sit between
      // them in the array but have no place in the page order.
      const order = state.pages.flatMap((p, i) => (p.isMaster ? [] : [i]));
      const from = order.findIndex((i) => state.pages[i].id === pageId);
      const to = from + (direction === 'up' ? -1 : 1);
      if (from === -1 || to < 0 || to >= order.length) return state;
      const pages = [...state.pages];
      [pages[order[from]], pages[order[to]]] = [pages[order[to]], pages[order[from]]];
      return { ...pushHistory(state), pages };
    }),

  loadTemplate: (templateName) => {
    const template = TEMPLATES.find((t) => t.name === templateName);
    if (!template) return;
    set((state) => ({
      ...pushHistory(state),
      projectName: template.name,
      preset: template.preset,
      isLandscape: template.isLandscape,
      pages: template.pages,
      // The generator returns the elements of one page at a time.
      elements: template.pages.flatMap((p) => template.elements(p.id)),
      activePageId: firstPageId(template.pages),
      selectedElementIds: [],
    }));
  },

  loadUserTemplate: (template) =>
    set((state) => ({
      ...pushHistory(state),
      projectName: template.name,
      preset: template.preset,
      isLandscape: template.isLandscape,
      pages: JSON.parse(JSON.stringify(template.pages)),
      elements: JSON.parse(JSON.stringify(template.elements)),
      variables: template.variables ? { ...template.variables } : {},
      textStyles: template.textStyles ?? DEFAULT_TEXT_STYLES,
      activePageId: firstPageId(template.pages),
      selectedElementIds: [],
    })),

  importProjectData: (data) =>
    set((state) => ({
      ...pushHistory(state),
      projectName: data.projectName || 'インポートしたドキュメント',
      preset: data.preset || 'A4',
      isLandscape: data.isLandscape ?? false,
      pages: data.pages,
      elements: data.elements,
      variables: data.variables ? { ...data.variables } : {},
      textStyles: data.textStyles ?? DEFAULT_TEXT_STYLES,
      printSettings: { ...DEFAULT_PRINT_SETTINGS, ...data.printSettings },
      mergeData: null,
      mergePreviewIndex: 0,
      activePageId: firstPageId(data.pages),
      selectedElementIds: [],
    })),

  clearProject: () =>
    set((state) => ({
      ...pushHistory(state),
      projectName: '新規デザイン',
      preset: 'A4',
      isLandscape: false,
      pages: [{ id: 'page-1', name: 'ページ 1', backgroundColor: '#ffffff' }],
      elements: [],
      variables: {},
      textStyles: DEFAULT_TEXT_STYLES,
      printSettings: DEFAULT_PRINT_SETTINGS,
      mergeData: null,
      mergePreviewIndex: 0,
      activePageId: 'page-1',
      selectedElementIds: [],
    })),

  undo: () =>
    set((state) => {
      if (state.past.length === 0) return state;
      endUpdateBurst();
      const previous = state.past[state.past.length - 1];
      const newPast = state.past.slice(0, -1);
      const currentSnapshot = takeSnapshot(state);
      const nextActivePageId =
        previous.pages.length > 0 && !previous.pages.some((p) => p.id === state.activePageId)
          ? firstPageId(previous.pages)
          : state.activePageId;

      return {
        past: newPast,
        future: [currentSnapshot, ...state.future],
        preset: previous.preset,
        isLandscape: previous.isLandscape,
        pages: previous.pages,
        elements: previous.elements,
        variables: previous.variables ?? {},
        textStyles: previous.textStyles,
        activePageId: nextActivePageId,
        selectedElementIds: [],
      };
    }),

  redo: () =>
    set((state) => {
      if (state.future.length === 0) return state;
      endUpdateBurst();
      const next = state.future[0];
      const newFuture = state.future.slice(1);
      const currentSnapshot = takeSnapshot(state);
      const nextActivePageId =
        next.pages.length > 0 && !next.pages.some((p) => p.id === state.activePageId)
          ? firstPageId(next.pages)
          : state.activePageId;

      return {
        past: [...state.past, currentSnapshot],
        future: newFuture,
        preset: next.preset,
        isLandscape: next.isLandscape,
        pages: next.pages,
        elements: next.elements,
        variables: next.variables ?? {},
        textStyles: next.textStyles,
        activePageId: nextActivePageId,
        selectedElementIds: [],
      };
    }),

  getPersistableData: () => {
    const s = get();
    return {
      projectName: s.projectName,
      preset: s.preset,
      isLandscape: s.isLandscape,
      pages: s.pages,
      elements: s.elements,
      variables: s.variables,
      textStyles: s.textStyles,
      printSettings: s.printSettings,
      mergeData: s.mergeData,
      showMarginGuides: s.showMarginGuides,
      marginSize: s.marginSize,
      showGridBackground: s.showGridBackground,
      colorSwatches: s.colorSwatches,
      updatedAt: new Date().toISOString(),
    };
  },
}));
