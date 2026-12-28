/**
 * Turns pages of the print deck into pictures. The browser draws each page
 * itself, as an SVG image wrapping the page's HTML, so formulas, mixed fonts,
 * punctuation spacing and vertical text come out as they do on screen. (A
 * library that redraws the DOM onto a canvas gets those wrong.)
 *
 * An SVG image can't load anything from outside, hence the work here: styles,
 * fonts and pictures all have to be written into it.
 */

interface CaptureOptions {
  /** Pixels per CSS pixel. */
  scale: number;
  /** Part of the page to capture, in CSS pixels. The whole page by default. */
  area?: { x: number; y: number; width: number; height: number };
}

export type CapturePage = (page: HTMLElement, options: CaptureOptions) => Promise<HTMLCanvasElement>;

const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK_NS = 'http://www.w3.org/1999/xlink';
const EMPTY_IMAGE = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

const readAsDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

const fetchAsDataUrl = async (url: string): Promise<string> => {
  const response = await fetch(url, { referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return readAsDataUrl(await response.blob());
};

/** The desktop app may show pictures from other sites, but not fetch them. */
const redrawAsDataUrl = async (url: string): Promise<string> => {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.referrerPolicy = 'no-referrer';
  image.src = url;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  canvas.getContext('2d')!.drawImage(image, 0, 0);
  return canvas.toDataURL('image/png');
};

type LoadUrl = (url: string, base?: string) => Promise<string>;

/** Loads each address once per export; what can't be read is left blank. */
const createLoader = (): LoadUrl => {
  const loaded = new Map<string, Promise<string>>();
  return (url, base = document.baseURI) => {
    if (url.startsWith('data:')) return Promise.resolve(url);
    let absolute: string;
    try {
      absolute = new URL(url, base).href;
    } catch {
      return Promise.resolve(EMPTY_IMAGE);
    }
    let result = loaded.get(absolute);
    if (!result) {
      result = fetchAsDataUrl(absolute)
        .catch(() => redrawAsDataUrl(absolute))
        .catch(() => {
          console.warn('Left out of the exported image:', absolute);
          return EMPTY_IMAGE;
        });
      loaded.set(absolute, result);
    }
    return result;
  };
};

// Text read back from the CSSOM always has its addresses in double quotes.
const CSS_URL = /url\("((?:[^"\\]|\\.)*)"\)/g;

const inlineCssUrls = async (css: string, load: LoadUrl, base?: string): Promise<string> => {
  const urls = new Set(
    [...css.matchAll(CSS_URL)].map((match) => match[1]).filter((url) => !/^(data:|#)/.test(url)),
  );
  const data = new Map<string, string>();
  for (const url of urls) data.set(url, await load(url.replace(/\\(.)/g, '$1'), base));
  return css.replace(CSS_URL, (whole, url) => (data.has(url) ? `url("${data.get(url)}")` : whole));
};

const fontKey = (family: string, weight: string, style: string, range: string): string =>
  [
    family.replace(/["']/g, ''),
    weight === 'bold' ? '700' : !weight || weight === 'normal' ? '400' : weight,
    style || 'normal',
    (range || 'U+0-10FFFF').replace(/\s/g, '').toUpperCase(),
  ].join('|');

const fontFaceCss = async (rule: CSSFontFaceRule, load: LoadUrl, base: string): Promise<string> => {
  const source = /url\("((?:[^"\\]|\\.)*)"\)/.exec(rule.style.getPropertyValue('src'));
  if (!source) return rule.cssText;
  // `font-display` goes too: the picture must not be drawn with a stand-in.
  const descriptors = ['font-family', 'font-weight', 'font-style', 'font-stretch', 'unicode-range']
    .map((name) => [name, rule.style.getPropertyValue(name)])
    .filter(([, value]) => value)
    .map(([name, value]) => `${name}:${value};`);
  return `@font-face{${descriptors.join('')}src:url("${await load(source[1], base)}");}`;
};

/** A character the font is responsible for, to see whether it has arrived. */
const sampleCharacter = (range: string): string => {
  const spans = [...range.matchAll(/U\+([0-9a-f?]+)(?:-([0-9a-f]+))?/gi)].map(([, from, to]) => [
    parseInt(from.replace(/\?/g, '0'), 16),
    parseInt(to ?? from.replace(/\?/g, 'f'), 16),
  ]);
  const letter = 'H'.codePointAt(0)!;
  if (!spans.length || spans.some(([from, to]) => from <= letter && letter <= to)) return 'H';
  return String.fromCodePoint(spans[0][0]);
};

interface Styles {
  css: string;
  /** One element per embedded font, showing a character in it. */
  probes: HTMLElement[];
}

const PROBE_SIZE = 20;

const createProbe = (font: CSSStyleDeclaration, index: number): HTMLElement => {
  const probe = document.createElement('div');
  probe.textContent = sampleCharacter(font.getPropertyValue('unicode-range'));
  probe.style.cssText =
    `position:absolute;left:${index * PROBE_SIZE}px;top:0;width:${PROBE_SIZE}px;height:${PROBE_SIZE}px;` +
    `overflow:hidden;color:#000;font-size:${PROBE_SIZE - 4}px;line-height:${PROBE_SIZE}px;`;
  probe.style.fontFamily = font.getPropertyValue('font-family');
  probe.style.fontWeight = font.getPropertyValue('font-weight').split(' ')[0];
  probe.style.fontStyle = font.getPropertyValue('font-style').split(' ')[0];
  return probe;
};

/** All styles of the app as one self-contained style sheet. */
const collectStyles = async (load: LoadUrl): Promise<Styles> => {
  const probes: HTMLElement[] = [];
  const fontsInUse = new Set(
    [...document.fonts]
      .filter((font) => font.status === 'loaded')
      .map((font) => fontKey(font.family, font.weight, font.style, font.unicodeRange)),
  );

  const sheetCss = async (sheet: CSSStyleSheet, base: string): Promise<string> => {
    const url = sheet.href ?? base;
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      return ''; // from another site
    }
    return rulesCss(rules, url);
  };

  const rulesCss = async (rules: CSSRuleList, base: string): Promise<string> => {
    const parts: string[] = [];
    for (const rule of rules) {
      if (rule instanceof CSSFontFaceRule) {
        const { style } = rule;
        const key = fontKey(
          style.getPropertyValue('font-family'),
          style.getPropertyValue('font-weight'),
          style.getPropertyValue('font-style'),
          style.getPropertyValue('unicode-range'),
        );
        if (fontsInUse.has(key)) {
          parts.push(await fontFaceCss(rule, load, base));
          probes.push(createProbe(style, probes.length));
        }
      } else if (rule instanceof CSSMediaRule) {
        // The picture has a window size of its own; go by the real one.
        if (matchMedia(rule.conditionText).matches) parts.push(await rulesCss(rule.cssRules, base));
      } else if (rule instanceof CSSLayerBlockRule || rule instanceof CSSSupportsRule) {
        const head = rule.cssText.slice(0, rule.cssText.indexOf('{'));
        parts.push(`${head}{${await rulesCss(rule.cssRules, base)}}`);
      } else if (rule instanceof CSSImportRule) {
        if (rule.styleSheet) parts.push(await sheetCss(rule.styleSheet, base));
      } else {
        parts.push(await inlineCssUrls(rule.cssText, load, base));
      }
    }
    return parts.join('\n');
  };

  const sheets: string[] = [];
  for (const sheet of document.styleSheets) sheets.push(await sheetCss(sheet, document.baseURI));
  return { css: sheets.join('\n'), probes };
};

/** A copy of the page with every picture written into it. */
const copyPage = async (page: HTMLElement, load: LoadUrl): Promise<HTMLElement> => {
  const copy = page.cloneNode(true) as HTMLElement;
  const originals = [page, ...page.querySelectorAll('*')];
  const copies = [copy, ...copy.querySelectorAll('*')];
  for (const [i, node] of copies.entries()) {
    const original = originals[i];
    for (const { name, namespaceURI } of [...node.attributes]) {
      // Fine in HTML, but an error in XML.
      if (name.includes(':') && !namespaceURI) node.removeAttribute(name);
    }
    if (node.getAttribute('style')?.includes('url(')) {
      const { cssText } = (original as HTMLElement | SVGElement).style;
      node.setAttribute('style', await inlineCssUrls(cssText, load));
    }
    if (original instanceof HTMLImageElement && node instanceof HTMLImageElement) {
      const url = original.currentSrc || original.src;
      const data = url ? await load(url) : EMPTY_IMAGE;
      if (data === EMPTY_IMAGE) {
        // Keep the space the picture takes up.
        const { width, height } = getComputedStyle(original);
        node.style.width = width;
        node.style.height = height;
      }
      if (original.parentElement instanceof HTMLPictureElement) {
        node.parentElement?.querySelectorAll('source').forEach((source) => source.remove());
      }
      node.removeAttribute('srcset');
      node.removeAttribute('loading');
      node.src = data;
    } else if (node instanceof SVGImageElement) {
      const url = node.href.baseVal;
      node.removeAttributeNS(XLINK_NS, 'href');
      if (url) node.setAttribute('href', await load(url));
    }
  }
  // Already part of the collected styles
  copy.querySelectorAll('style').forEach((style) => style.remove());
  return copy;
};

/**
 * Wrap a copied page so that it inherits what it does in the app. The font
 * probes go into a strip below the page.
 */
const buildSvg = (
  page: HTMLElement,
  copy: HTMLElement,
  { css, probes }: Styles,
  width: number,
  height: number,
): string => {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  const holder = document.createElementNS(SVG_NS, 'foreignObject');
  holder.setAttribute('width', '100%');
  holder.setAttribute('height', '100%');

  const style = document.createElement('style');
  style.textContent = css;
  // `lang` on the root decides which font Japanese text falls back to.
  const root = document.documentElement.cloneNode(false) as HTMLElement;
  const body = document.body.cloneNode(false) as HTMLElement;
  const inherited = getComputedStyle(page.parentElement ?? page);
  const parent = document.createElement('div');
  // Not the line height: it reads back in pixels, too large for small text. The
  // app's one comes from the root element's own styles.
  for (const name of ['color', 'font-family', '-webkit-font-smoothing']) {
    parent.style.setProperty(name, inherited.getPropertyValue(name));
  }
  parent.append(copy);
  const strip = document.createElement('div');
  strip.style.cssText = `position:absolute;left:0;top:${height - PROBE_SIZE}px;`;
  strip.append(...probes.map((probe) => probe.cloneNode(true)));
  body.append(parent, strip);
  root.append(style, body);
  holder.append(root);
  svg.append(holder);

  return (
    new XMLSerializer()
      .serializeToString(svg)
      // Characters that may not appear in XML
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|\p{Surrogate}/gu, '')
  );
};

/**
 * An SVG image counts as loaded before the fonts inside it do, and text in a
 * missing font is drawn invisible. Wait until each font's probe shows up.
 */
const waitForFonts = async (image: HTMLImageElement, count: number): Promise<void> => {
  if (count === 0) return;
  const canvas = document.createElement('canvas');
  canvas.width = count * PROBE_SIZE;
  canvas.height = PROBE_SIZE;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  // The browser itself gives up and shows a stand-in after 3 seconds.
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, PROBE_SIZE - image.naturalHeight);
    const isDrawn = (index: number) =>
      context
        .getImageData(index * PROBE_SIZE, 0, PROBE_SIZE, PROBE_SIZE)
        .data.some((value, i) => i % 4 === 3 && value > 0);
    if (Array.from({ length: count }, (_, i) => i).every(isDrawn)) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  console.warn('Some fonts did not load in the exported image.');
};

/**
 * Get ready to capture pages. They have to be laid out (not `display: none`)
 * by now, and must not change their styles or fonts until the last capture.
 */
export const createPageCapture = async (pages: Iterable<HTMLElement>): Promise<CapturePage> => {
  // Fonts are only requested once text using them is laid out.
  for (const page of pages) page.getBoundingClientRect();
  await document.fonts.ready;
  const load = createLoader();
  const styles = await collectStyles(load);

  return async (page, { scale, area }) => {
    const { width, height } = page.getBoundingClientRect();
    const { x, y, width: areaW, height: areaH } = area ?? { x: 0, y: 0, width, height };
    // An SVG image is a whole number of pixels in size.
    const svgW = Math.max(Math.ceil(width), styles.probes.length * PROBE_SIZE);
    const svgH = Math.ceil(height) + PROBE_SIZE;
    const svg = buildSvg(page, await copyPage(page, load), styles, svgW, svgH);

    const image = new Image();
    // Not a blob: address: the canvas couldn't be read afterwards.
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    await image.decode();
    await waitForFonts(image, styles.probes.length);

    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(areaW * scale);
    canvas.height = Math.floor(areaH * scale);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('画像を描画できませんでした。');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, -x * scale, -y * scale, svgW * scale, svgH * scale);
    return canvas;
  };
};
