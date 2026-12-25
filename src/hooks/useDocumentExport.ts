import React, { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { invoke } from '@tauri-apps/api/core';
import { open, save } from '@tauri-apps/plugin-dialog';
import { writeFile } from '@tauri-apps/plugin-fs';
import { join } from '@tauri-apps/api/path';
import { useDocumentStore } from '../store/useDocumentStore';
import { downloadInBrowser, isTauriRuntime, saveSingleFile, toFileStem } from '../utils/fileOutput';
import { parseProjectFile } from '../utils/projectFile';
import { getSheetLayout } from '../utils/printLayout';

// Loaded on first export to keep startup light.
// html2canvas-pro: maintained fork that parses modern CSS colors (oklch/lab/
// color()) which Tailwind v4 emits and the original html2canvas cannot handle.
const loadHtml2Canvas = async () => (await import('html2canvas-pro')).default;

/**
 * Prepare the hidden print deck (#dtp-print-container) for raster capture:
 * move it on-screen but off-viewport so html2canvas can lay it out and measure
 * real page sizes. Returns a cleanup function that restores it.
 */
const preparePrintCapture = (): (() => void) => {
  const container = document.getElementById('dtp-print-container') as HTMLElement | null;
  if (!container) return () => {};
  const prevStyle = container.getAttribute('style') || '';
  container.classList.remove('hidden');
  container.style.cssText =
    'display:block;position:fixed;left:-100000px;top:0;z-index:-1;pointer-events:none;';
  return () => {
    container.setAttribute('style', prevStyle);
    container.classList.add('hidden');
  };
};

/**
 * html2canvas draws vertical text with overlapping characters. Its SVG-based
 * mode gets it right but can't load the bundled web fonts, so only the vertical
 * text itself goes through that mode and is swapped for the resulting picture.
 */
const rasterizeVerticalText = async (pageEl: HTMLElement, scale: number): Promise<() => void> => {
  const html2canvas = await loadHtml2Canvas();
  const restore: (() => void)[] = [];
  for (const node of pageEl.querySelectorAll<HTMLElement>('[data-vertical-text]')) {
    // That mode draws nothing for elements far off-screen, where the deck is
    // parked, so capture a copy placed behind the editor instead.
    const copy = node.cloneNode(true) as HTMLElement;
    copy.style.cssText += `;position:fixed;left:0;top:0;z-index:-1;width:${node.offsetWidth}px;height:${node.offsetHeight}px;`;
    document.body.append(copy);
    const canvas = await html2canvas(copy, {
      foreignObjectRendering: true,
      backgroundColor: null,
      logging: false,
      scale,
    }).finally(() => copy.remove());
    const image = new Image();
    image.src = canvas.toDataURL('image/png');
    image.style.cssText = `width:${node.offsetWidth}px;height:${node.offsetHeight}px;display:block;max-width:none;`;
    await image.decode();
    node.before(image);
    const { display } = node.style;
    node.style.display = 'none';
    restore.push(() => {
      image.remove();
      node.style.display = display;
    });
  }
  return () => restore.forEach((undo) => undo());
};

/** Wait until everything in the print deck has actually been drawn. */
const waitForDeck = async (): Promise<void> => {
  const deck = document.getElementById('dtp-print-container');
  const deadline = Date.now() + 60_000;
  const isBusy = () =>
    !!deck?.querySelector('[data-pending]') ||
    [...(deck?.querySelectorAll('img') ?? [])].some((img) => !img.complete);
  do {
    await new Promise((resolve) => setTimeout(resolve, 50));
    if (Date.now() > deadline) throw new Error('図や画像の描画が60秒以内に終わりませんでした。');
  } while (isBusy());
  await document.fonts.ready;
  // Linked text frames are divided up again when a font has arrived.
  await new Promise((resolve) => setTimeout(resolve, 50));
};

const currentSheet = () => {
  const { preset, isLandscape, printSettings } = useDocumentStore.getState();
  return getSheetLayout(preset, isLandscape, printSettings);
};

export function useDocumentExport(onBeforeImport: () => void) {
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState('');
  const [isPrinting, setIsPrinting] = useState(false);
  // While true, the print deck holds every merge record instead of just one.
  const [isOutputting, setIsOutputting] = useState(false);

  useEffect(() => {
    const handleAfterPrint = () => setIsPrinting(false);
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  const handleExportJSON = useCallback(async () => {
    const {
      projectName,
      preset,
      isLandscape,
      pages,
      elements,
      variables,
      textStyles,
      printSettings,
    } = useDocumentStore.getState();
    // Merge data stays out on purpose: it is often a list of real people, and
    // project files get shared.
    const data = {
      projectName,
      preset,
      isLandscape,
      pages,
      elements,
      variables,
      textStyles,
      printSettings,
      version: __APP_VERSION__,
    };

    try {
      await saveSingleFile(
        {
          fileName: `${toFileStem(projectName)}_project.dtp`,
          filterName: 'DTP Project',
          extensions: ['dtp', 'json'],
          mimeType: 'application/json',
        },
        () => new TextEncoder().encode(JSON.stringify(data, null, 2)),
      );
    } catch (err) {
      console.error('JSON export failed:', err);
      alert(
        `プロジェクトのエクスポート中にエラーが発生しました。\n${String(
          err instanceof Error ? err.message : err,
        )}`,
      );
    }
  }, []);

  const handleImportJSON = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset so that importing the same file again fires a change event.
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const project = parseProjectFile(JSON.parse(event.target?.result as string));
        if (project) {
          onBeforeImport();
          useDocumentStore.getState().importProjectData(project);
          alert('プロジェクトのインポートに成功しました！');
        } else {
          alert('無効なファイル形式です。DTP Web Designerのプロジェクトファイルを選択してください。');
        }
      } catch {
        alert('ファイルの読み込み中にエラーが発生しました。');
      }
    };
    reader.readAsText(file);
  }, [onBeforeImport]);

  /** Shared frame of all outputs: progress overlay, full deck, error report. */
  const isBusyRef = useRef(false);
  const runOutput = useCallback(async (label: string, task: () => Promise<void>) => {
    if (isBusyRef.current) return;
    isBusyRef.current = true;
    useDocumentStore.getState().setSelectedElementIds([]);
    flushSync(() => {
      setExporting(true);
      setExportProgress('ページを準備しています...');
      setIsOutputting(true);
    });
    try {
      await waitForDeck();
      const cutOff = document.querySelectorAll('#dtp-print-container [data-thread-overflow]').length;
      if (
        cutOff > 0 &&
        !confirm(
          `連結したテキストが最後の枠に収まらず、${cutOff}か所で文章の続きが出力されません。\nこのまま続けますか？`,
        )
      ) {
        return;
      }
      await task();
    } catch (e) {
      console.error(`${label} export failed:`, e);
      alert(
        `${label}の書き出し中にエラーが発生しました。\n${String(e instanceof Error ? e.message : e)}`,
      );
    } finally {
      isBusyRef.current = false;
      setIsOutputting(false);
      setExporting(false);
      setExportProgress('');
    }
  }, []);

  /** Run `task` with the document name as the window title (PDF metadata). */
  const withDocumentTitle = async (task: () => Promise<void> | void) => {
    const originalTitle = document.title;
    document.title = useDocumentStore.getState().projectName.trim() || 'Untitled';
    try {
      await task();
    } finally {
      document.title = originalTitle;
    }
  };

  const handlePrintToPDF = useCallback(
    () =>
      runOutput('印刷', () =>
        withDocumentTitle(() => {
          flushSync(() => setIsPrinting(true));
          window.print();
          setIsPrinting(false);
        }),
      ),
    [runOutput],
  );

  /** Desktop only: vector PDF written straight to a file. */
  const handleExportVectorPDF = useCallback(async () => {
    const path = await save({
      defaultPath: `${toFileStem(useDocumentStore.getState().projectName)}.pdf`,
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    });
    if (!path) return;
    await runOutput('PDF', () =>
      withDocumentTitle(async () => {
        setExportProgress('PDFファイルを保存しています...');
        const { sheetW, sheetH } = currentSheet();
        await invoke('print_to_pdf', { path, widthIn: sheetW / 96, heightIn: sheetH / 96 });
      }),
    );
  }, [runOutput]);

  const handleExportPDFDirectly = useCallback(() => runOutput('PDF', async () => {
    const { projectName } = useDocumentStore.getState();
    const cleanup = preparePrintCapture();
    try {
      const { sheetMmW: pdfW, sheetMmH: pdfH } = currentSheet();

      const [html2canvas, { jsPDF }] = await Promise.all([loadHtml2Canvas(), import('jspdf')]);
      const pdf = new jsPDF({
        orientation: pdfW > pdfH ? 'landscape' : 'portrait',
        unit: 'mm',
        format: [pdfW, pdfH],
      });

      const pageContainers = document.querySelectorAll('.dtp-printable-page');

      for (let i = 0; i < pageContainers.length; i++) {
        setExportProgress(`ページ ${i + 1} / ${pageContainers.length} を処理中...`);
        const el = pageContainers[i] as HTMLElement;

        const restoreText = await rasterizeVerticalText(el, 2.5);
        const canvas = await html2canvas(el, {
          scale: 2.5,
          useCORS: true,
          logging: false,
          backgroundColor: '#ffffff',
        }).finally(restoreText);

        const imgData = canvas.toDataURL('image/jpeg', 0.95);
        if (i > 0) pdf.addPage();
        pdf.addImage(imgData, 'JPEG', 0, 0, pdfW, pdfH);
      }

      setExportProgress('PDFファイルを保存しています...');
      await saveSingleFile(
        {
          fileName: `${toFileStem(projectName)}_export.pdf`,
          filterName: 'PDF',
          extensions: ['pdf'],
          mimeType: 'application/pdf',
        },
        (fileName) => {
          pdf.setProperties({
            title: fileName.replace(/\.pdf$/i, '') || projectName,
            subject: projectName,
            creator: 'DTP Web Designer',
          });
          return new Uint8Array(pdf.output('arraybuffer') as ArrayBuffer);
        },
      );
    } finally {
      cleanup();
    }
  }), [runOutput]);

  const handleExportAsPNG = useCallback(() => runOutput('PNG画像', async () => {
    const { projectName } = useDocumentStore.getState();
    const { offset, pageW, pageH } = currentSheet();
    const cleanup = preparePrintCapture();
    try {
      const pageContainers = document.querySelectorAll('.dtp-printable-page');

      // Browsers can't write into a folder; each page is downloaded instead.
      const dir = isTauriRuntime()
        ? await open({ directory: true, title: 'PNG画像の保存先フォルダを選択' })
        : null;
      if (isTauriRuntime() && !dir) return;
      const html2canvas = await loadHtml2Canvas();

      for (let i = 0; i < pageContainers.length; i++) {
        setExportProgress(`ページ ${i + 1} / ${pageContainers.length} を処理中...`);
        const el = pageContainers[i] as HTMLElement;

        const restoreText = await rasterizeVerticalText(el, 2);
        const canvas = await html2canvas(el, {
          scale: 2,
          useCORS: true,
          logging: false,
          backgroundColor: '#ffffff',
          // Just the finished page, without bleed and crop marks.
          x: offset,
          y: offset,
          width: pageW,
          height: pageH,
        }).finally(restoreText);

        const blob: Blob = await new Promise((resolve, reject) =>
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png'),
        );
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const filename = `${toFileStem(projectName)}_page_${i + 1}.png`;
        if (dir) {
          await writeFile(await join(dir, filename), bytes);
        } else {
          downloadInBrowser(filename, bytes, 'image/png');
        }
      }
    } finally {
      cleanup();
    }
  }), [runOutput]);

  return {
    exporting,
    exportProgress,
    isPrinting,
    isOutputting,
    handleExportJSON,
    handleImportJSON,
    handlePrintToPDF,
    handleExportVectorPDF,
    handleExportPDFDirectly,
    handleExportAsPNG,
  };
}
