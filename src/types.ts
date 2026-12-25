export type ElementType = 'text' | 'markdown' | 'latex' | 'typst' | 'html' | 'image' | 'shape' | 'mermaid';

export type ShapeType = 'rectangle' | 'circle' | 'triangle' | 'line' | 'arrow' | 'star';

export interface ImageFilters {
  brightness: number;
  contrast: number;
  saturate: number;
  grayscale: number;
  blur: number;
}

export interface DTPElement {
  id: string;
  type: ElementType;
  x: number; // in pixels
  y: number; // in pixels
  width: number; // in pixels
  height: number; // in pixels
  rotation: number; // in degrees
  opacity: number; // 0 to 1
  locked: boolean;
  visible: boolean;
  pageId: string; // references a page ID
  groupId?: string; // elements sharing the same groupId move/select together

  // Text / Content attributes
  text?: string;
  fontFamily?: string;
  fontSize?: number; // in px
  fontWeight?: string; // 'normal', 'medium', 'bold', etc.
  fontStyle?: string; // 'normal', 'italic'
  textAlign?: 'left' | 'center' | 'right' | 'justify';
  color?: string;
  lineHeight?: number;
  letterSpacing?: number;

  // Markdown-only accent colors (inline `code` text, [link](url) text).
  // Previously hardcoded (pink/indigo) and not user-configurable.
  codeColor?: string;
  linkColor?: string;
  // Table header row background (the shaded top row of a Markdown table).
  tableHeaderColor?: string;

  // Content position within the element's box.
  alignH?: 'left' | 'center' | 'right';
  alignV?: 'top' | 'center' | 'bottom';

  // Visual Styling attributes
  backgroundColor?: string;
  padding?: number; // in px
  borderRadius?: number; // in px
  borderWidth?: number; // in px
  borderStyle?: 'none' | 'solid' | 'dashed' | 'dotted';
  borderColor?: string;
  boxShadow?: 'none' | 'sm' | 'md' | 'lg' | 'xl';

  // Shape specific
  shapeType?: ShapeType;
  fillColor?: string; // shapes use this

  // Image specific
  imageUrl?: string;
  imageFilters?: ImageFilters;
  aspectRatioLocked?: boolean;
  columnCount?: number;
  textWrapEnabled?: boolean;
  /** Clear space kept around wrapped images/shapes, in px. */
  wrapGap?: number;
  /** Text elements only; 'vertical' sets lines from right to left. */
  writingMode?: 'horizontal' | 'vertical';
  /** The text style this element follows. */
  styleId?: string;
  /** Text elements only: the frame this text continues in (see utils/threads). */
  nextFrameId?: string;
}

export type TextStyleProps = Partial<
  Pick<
    DTPElement,
    | 'fontFamily'
    | 'fontSize'
    | 'fontWeight'
    | 'fontStyle'
    | 'textAlign'
    | 'color'
    | 'lineHeight'
    | 'letterSpacing'
  >
>;

/** Named character formatting shared by any number of elements. */
export interface TextStyle {
  id: string;
  name: string;
  /** Attributes left out here are not controlled by the style. */
  props: TextStyleProps;
}

export interface PrintSettings {
  bleedMm: number;
  cropMarks: boolean;
}

export interface Page {
  id: string;
  name: string;
  backgroundColor: string;
  isMaster?: boolean;
}

export type PagePreset = 'A4' | 'Letter' | 'Postcard' | 'Square' | 'BusinessCard';

export interface PageDimensions {
  width: number;  // in px
  height: number; // in px
  mmWidth: number;
  mmHeight: number;
  name: string;
}

export const PRESETS: Record<PagePreset, PageDimensions> = {
  A4: { width: 794, height: 1123, mmWidth: 210, mmHeight: 297, name: 'A4' },
  Letter: { width: 816, height: 1056, mmWidth: 216, mmHeight: 279, name: 'Letter (US)' },
  Postcard: { width: 378, height: 559, mmWidth: 100, mmHeight: 148, name: 'Postcard' },
  Square: { width: 756, height: 756, mmWidth: 200, mmHeight: 200, name: 'Square' },
  BusinessCard: { width: 344, height: 208, mmWidth: 91, mmHeight: 55, name: 'Business Card' }
};

export type DocumentVariables = Record<string, string>;

/** Rows of a CSV file; each one produces its own copy of the document. */
export interface MergeData {
  fileName: string;
  columns: string[];
  records: DocumentVariables[];
}

export interface Project {
  id: string;
  name: string;
  preset: PagePreset;
  isLandscape: boolean;
  pages: Page[];
  elements: DTPElement[];
  variables?: DocumentVariables;
  updatedAt: string;
}
