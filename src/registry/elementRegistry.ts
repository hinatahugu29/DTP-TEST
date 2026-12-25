import { DTPElement, ElementType, ImageFilters, ShapeType } from '../types';

export interface ElementTypeMetadata {
  type: ElementType;
  label: string;
  defaultWidth: number;
  defaultHeight: number;
  defaultText?: string;
  defaultFontSize?: number;
  defaultPadding: number;
  defaultBorderRadius: number;
  /** Whether the element uses text/typography inspector controls. */
  supportsTypography: boolean;
  /** Whether the element supports variable token substitution ({{...}}). */
  supportsVariables: boolean;
  /** Whether alignH/alignV content box positioning applies. */
  supportsBoxAlignment: boolean;
  /** Default box alignment center (e.g. LaTeX / Mermaid). */
  centerContentByDefault: boolean;
}

export const DEFAULT_IMAGE_FILTERS: ImageFilters = {
  brightness: 100,
  contrast: 100,
  saturate: 100,
  grayscale: 0,
  blur: 0,
};

export const ELEMENT_REGISTRY: Record<ElementType, ElementTypeMetadata> = {
  text: {
    type: 'text',
    label: 'テキスト',
    defaultWidth: 250,
    defaultHeight: 120,
    defaultText: '新しいテキストブロック。インスペクタで書式を自由に変更可能。',
    defaultFontSize: 15,
    defaultPadding: 8,
    defaultBorderRadius: 4,
    supportsTypography: true,
    supportsVariables: true,
    supportsBoxAlignment: true,
    centerContentByDefault: false,
  },
  markdown: {
    type: 'markdown',
    label: 'Markdown',
    defaultWidth: 250,
    defaultHeight: 120,
    defaultText: '### 新しい見出し\n- リスト項目1\n- リスト項目2\n\nダブルクリックして編集...',
    defaultFontSize: 13,
    defaultPadding: 8,
    defaultBorderRadius: 4,
    supportsTypography: true,
    supportsVariables: true,
    supportsBoxAlignment: true,
    centerContentByDefault: false,
  },
  latex: {
    type: 'latex',
    label: 'LaTeX 数式',
    defaultWidth: 250,
    defaultHeight: 120,
    defaultText: '\\sum_{n=1}^{\\infty} \\frac{1}{n^2} = \\frac{\\pi^2}{6}',
    defaultFontSize: 13,
    defaultPadding: 8,
    defaultBorderRadius: 4,
    supportsTypography: false,
    supportsVariables: true,
    supportsBoxAlignment: true,
    centerContentByDefault: true,
  },
  typst: {
    type: 'typst',
    label: 'Typst 組版',
    defaultWidth: 340,
    defaultHeight: 200,
    defaultText:
      '= Typst 組版ブロック\n\n数式も表もベクター品質で高速描画：\n\n$ sum_(k=1)^n k = (n(n+1)) / 2 $\n\n#table(\n  columns: (1fr, 1fr),\n  stroke: 0.5pt + luma(180),\n  [*項目*], [*値*],\n  [ページ], [{{page}} / {{pages}}],\n  [日付], [{{date}}],\n)',
    defaultFontSize: 13,
    defaultPadding: 8,
    defaultBorderRadius: 4,
    supportsTypography: false,
    supportsVariables: true,
    supportsBoxAlignment: true,
    centerContentByDefault: false,
  },
  html: {
    type: 'html',
    label: 'カスタム HTML',
    defaultWidth: 250,
    defaultHeight: 120,
    defaultText:
      '<div style="background: #e0f2fe; color: #0369a1; padding: 12px; border-radius: 8px; font-weight: bold; text-align: center;">\n  ✨ カスタムHTMLバッジ\n</div>',
    defaultFontSize: 16,
    defaultPadding: 8,
    defaultBorderRadius: 4,
    supportsTypography: false,
    supportsVariables: true,
    supportsBoxAlignment: true,
    centerContentByDefault: false,
  },
  image: {
    type: 'image',
    label: '画像',
    defaultWidth: 320,
    defaultHeight: 240,
    defaultFontSize: 13,
    defaultPadding: 8,
    defaultBorderRadius: 4,
    supportsTypography: false,
    supportsVariables: true,
    supportsBoxAlignment: false,
    centerContentByDefault: false,
  },
  shape: {
    type: 'shape',
    label: '図形',
    defaultWidth: 120,
    defaultHeight: 120,
    defaultFontSize: 13,
    defaultPadding: 0,
    defaultBorderRadius: 0,
    supportsTypography: false,
    supportsVariables: false,
    supportsBoxAlignment: false,
    centerContentByDefault: false,
  },
  mermaid: {
    type: 'mermaid',
    label: 'Mermaid 図',
    defaultWidth: 320,
    defaultHeight: 240,
    defaultText:
      'graph TD\n  A[開始] --> B(処理)\n  B --> C{条件}\n  C -->|Yes| D[結果1]\n  C -->|No| E[結果2]',
    defaultFontSize: 13,
    defaultPadding: 8,
    defaultBorderRadius: 4,
    supportsTypography: false,
    supportsVariables: true,
    supportsBoxAlignment: false,
    centerContentByDefault: true,
  },
};

export interface CreateElementParams {
  type: ElementType;
  pageId: string;
  pageWidth: number;
  pageHeight: number;
  snapToGrid: boolean;
  shapeType?: ShapeType;
  overrides?: Partial<DTPElement>;
}

/**
 * Factory for creating a new DTPElement with consistent defaults from the
 * element registry.
 */
export function createDefaultElement(params: CreateElementParams): DTPElement {
  const { type, pageId, pageWidth, pageHeight, snapToGrid, shapeType, overrides } = params;
  const meta = ELEMENT_REGISTRY[type];

  const elW = overrides?.width ?? meta.defaultWidth;
  const elH = overrides?.height ?? meta.defaultHeight;
  const spawnX = Math.round((pageWidth - elW) / 2);
  const spawnY = Math.round((pageHeight - elH) / 2);

  return {
    id: `el-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    type,
    x: snapToGrid ? Math.round(spawnX / 10) * 10 : spawnX,
    y: snapToGrid ? Math.round(spawnY / 10) * 10 : spawnY,
    width: elW,
    height: elH,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    pageId,

    text: meta.defaultText,
    fontFamily: 'sans-serif',
    fontSize: meta.defaultFontSize ?? 13,
    fontWeight: 'normal',
    textAlign: 'left',
    color: '#1e293b',
    padding: meta.defaultPadding,
    borderRadius: meta.defaultBorderRadius,
    borderWidth: 0,
    borderStyle: 'none',
    borderColor: '#e2e8f0',
    boxShadow: 'none',

    shapeType,
    fillColor: type === 'shape' ? '#4f46e5' : undefined,
    imageUrl: type === 'image' ? '' : undefined,
    imageFilters: type === 'image' ? { ...DEFAULT_IMAGE_FILTERS } : undefined,
    aspectRatioLocked: type === 'image',

    ...overrides,
  };
}
