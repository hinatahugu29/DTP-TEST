import fs from 'node:fs';
import path from 'node:path';
import katex from 'katex';
import { describe, expect, it } from 'vitest';
import { parseCsv, toMergeData } from '../csv';
import { getPageDimensions } from '../geometry';
import { DEFAULT_PRINT_SETTINGS, findBleedIssues, getSheetLayout } from '../printLayout';
import { parseProjectFile } from '../projectFile';
import { extractVariableKeys } from '../variables';

const SAMPLES_DIR = path.resolve(__dirname, '../../../docs/samples');

const dtpFiles = fs
  .readdirSync(SAMPLES_DIR)
  .filter((name) => name.endsWith('.dtp'))
  .sort();

const csvFiles = fs
  .readdirSync(SAMPLES_DIR)
  .filter((name) => name.endsWith('.csv'))
  .sort();

describe('docs/samples (.dtp files)', () => {
  it('contains the full sample set across all 5 paper presets', () => {
    expect(dtpFiles.length).toBeGreaterThanOrEqual(7);
    const presets = new Set(
      dtpFiles.map((file) => {
        const raw = JSON.parse(fs.readFileSync(path.join(SAMPLES_DIR, file), 'utf8'));
        return parseProjectFile(raw)?.preset;
      }),
    );
    expect(presets).toEqual(new Set(['A4', 'Letter', 'Postcard', 'Square', 'BusinessCard']));
  });

  it.each(dtpFiles)('%s is valid, fits its pages, and has clean styles/bleed/LaTeX', (file) => {
    const raw = JSON.parse(fs.readFileSync(path.join(SAMPLES_DIR, file), 'utf8'));
    const parsed = parseProjectFile(raw);
    expect(parsed).not.toBeNull();
    if (!parsed) return;

    // No broken elements dropped or thread links stripped during validation
    expect(parsed.elements).toHaveLength(raw.elements.length);
    for (let i = 0; i < raw.elements.length; i++) {
      expect(parsed.elements[i].nextFrameId).toBe(raw.elements[i].nextFrameId);
    }

    const pageIds = new Set(parsed.pages.map((p) => p.id));
    const styleIds = new Set((parsed.textStyles ?? []).map((s) => s.id));
    const { width, height } = getPageDimensions(parsed.preset, parsed.isLandscape);

    for (const el of parsed.elements) {
      expect(pageIds.has(el.pageId), `${file}:${el.id} pageId`).toBe(true);
      expect(el.x + el.width / 2, `${file}:${el.id} centerX`).toBeGreaterThanOrEqual(0);
      expect(el.x + el.width / 2, `${file}:${el.id} centerX`).toBeLessThanOrEqual(width);
      expect(el.y + el.height / 2, `${file}:${el.id} centerY`).toBeGreaterThanOrEqual(0);
      expect(el.y + el.height / 2, `${file}:${el.id} centerY`).toBeLessThanOrEqual(height);

      if (el.type === 'text') {
        expect(el.x, `${file}:${el.id} text left`).toBeGreaterThanOrEqual(0);
        expect(el.y, `${file}:${el.id} text top`).toBeGreaterThanOrEqual(0);
        expect(el.x + el.width, `${file}:${el.id} text right`).toBeLessThanOrEqual(width);
        expect(el.y + el.height, `${file}:${el.id} text bottom`).toBeLessThanOrEqual(height);
      }

      // Text frames do not render math, so a formula would show as raw source
      if (el.type === 'text') {
        expect(el.text ?? '', `${file}:${el.id} raw LaTeX`).not.toMatch(/\$[^$]*\\[^$]*\$/);
      }

      if (el.styleId) {
        expect(styleIds.has(el.styleId), `${file}:${el.id} styleId ${el.styleId}`).toBe(true);
      }

      if (el.type === 'latex' && el.text) {
        expect(() =>
          katex.renderToString(el.text!, { displayMode: true, throwOnError: true }),
        ).not.toThrow();
      }
    }

    // Bleed-enabled samples should already extend edge graphics into the bleed
    const sheet = getSheetLayout(
      parsed.preset,
      parsed.isLandscape,
      parsed.printSettings ?? DEFAULT_PRINT_SETTINGS,
    );
    const bleedIssues = findBleedIssues(
      parsed.elements,
      parsed.pages,
      sheet.pageW,
      sheet.pageH,
      sheet.bleed,
    );
    expect(bleedIssues, `${file} bleed issues`).toEqual([]);
  });
});

describe('docs/samples (.csv merge pairs)', () => {
  const pairs: [string, string][] = [
    ['nafuda.dtp', 'nafuda.csv'],
    ['tenrankai-hagaki.dtp', 'tenrankai-atesaki.csv'],
    ['shuryosho.dtp', 'shuryosho.csv'],
  ];

  it('includes all expected CSV files', () => {
    expect(csvFiles).toEqual(expect.arrayContaining(pairs.map(([, csv]) => csv)));
  });

  it.each(pairs)('%s matches columns in %s', (dtpFile, csvFile) => {
    const rawDtp = JSON.parse(fs.readFileSync(path.join(SAMPLES_DIR, dtpFile), 'utf8'));
    const parsed = parseProjectFile(rawDtp)!;
    const usedKeys = new Set(
      parsed.elements.flatMap((el) => extractVariableKeys(el.text ?? '')),
    );

    const csvText = fs.readFileSync(path.join(SAMPLES_DIR, csvFile), 'utf8');
    const merge = toMergeData(csvFile, parseCsv(csvText));
    expect(merge).not.toBeNull();
    expect(merge!.records.length).toBeGreaterThanOrEqual(3);

    for (const col of merge!.columns) {
      expect(usedKeys.has(col), `${dtpFile} should reference {{${col}}} from ${csvFile}`).toBe(
        true,
      );
    }
  });
});
