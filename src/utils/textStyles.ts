import { DTPElement, TextStyle, TextStyleProps } from '../types';

export const TEXT_STYLE_KEYS = [
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'textAlign',
  'color',
  'lineHeight',
  'letterSpacing',
] as const satisfies readonly (keyof TextStyleProps)[];

/** What an element that never had the attribute set is displayed with. */
const FALLBACKS: Required<TextStyleProps> = {
  fontFamily: 'sans-serif',
  fontSize: 14,
  fontWeight: 'normal',
  fontStyle: 'normal',
  textAlign: 'left',
  color: '#000000',
  lineHeight: 1.4,
  letterSpacing: 0,
};

const valueOf = (el: DTPElement, key: (typeof TEXT_STYLE_KEYS)[number]) => el[key] ?? FALLBACKS[key];

export const DEFAULT_TEXT_STYLES: TextStyle[] = [
  { id: 'style-h1', name: '見出し1', props: { fontFamily: 'sans-serif', fontSize: 28, fontWeight: 'bold', color: '#0f172a', lineHeight: 1.3, fontStyle: 'normal', letterSpacing: 0 } },
  { id: 'style-h2', name: '見出し2', props: { fontFamily: 'sans-serif', fontSize: 20, fontWeight: 'semibold', color: '#1e293b', lineHeight: 1.4, fontStyle: 'normal', letterSpacing: 0 } },
  { id: 'style-body', name: '本文', props: { fontFamily: 'sans-serif', fontSize: 13, fontWeight: 'normal', color: '#1e293b', lineHeight: 1.7, fontStyle: 'normal', letterSpacing: 0 } },
  { id: 'style-caption', name: 'キャプション', props: { fontFamily: 'sans-serif', fontSize: 10, fontWeight: 'normal', color: '#64748b', lineHeight: 1.5, fontStyle: 'normal', letterSpacing: 0 } },
];

export const supportsTextStyle = (el: DTPElement): boolean =>
  el.type === 'text' || el.type === 'markdown';

export const captureStyleProps = (el: DTPElement): TextStyleProps =>
  Object.fromEntries(TEXT_STYLE_KEYS.map((key) => [key, valueOf(el, key)]));

/** Give an element a style, replacing the formatting the style controls. */
export const applyStyle = (el: DTPElement, style: TextStyle): DTPElement => ({
  ...el,
  ...style.props,
  styleId: style.id,
});

/** True when an element has been formatted away from its style by hand. */
export const hasStyleOverrides = (el: DTPElement, style: TextStyle): boolean =>
  TEXT_STYLE_KEYS.some(
    (key) => style.props[key] !== undefined && valueOf(el, key) !== style.props[key],
  );

/**
 * Carry a changed style over to an element using it. Attributes the user has
 * changed on the element itself are left alone.
 */
export const followStyleChange = (
  el: DTPElement,
  before: TextStyleProps,
  after: TextStyleProps,
): DTPElement => {
  const updates = TEXT_STYLE_KEYS.filter((key) => {
    if (after[key] === undefined || after[key] === before[key]) return false;
    return before[key] === undefined || valueOf(el, key) === before[key];
  }).map((key) => [key, after[key]]);
  return updates.length > 0 ? { ...el, ...Object.fromEntries(updates) } : el;
};
