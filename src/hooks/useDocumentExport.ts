import React, { useCallback, useEffect, useState } from 'react';
import { open } from '@tauri-apps/plugin-dialog';
import { writeFile } from '@tauri-apps/plugin-fs';
import { join } from '@tauri-apps/api/path';
import { PRESETS } from '../types';
import { useDocumentStore } from '../store/useDocumentStore';
import { downloadInBrowser, isTauriRuntime, saveSingleFile, toFileStem } from '../utils/fileOutput';
import { parseProjectFile } from '../utils/projectFile';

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

export function useDocumentExport() {
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState('');
  const [isPrinting, setIsPrinting] = useState(false);

  useEffect(() => {
    const handleAfterPrint = () => setIsPrinting(false);
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  const handleExportJSON = useCallback(async () => {
    const { projectName, preset, isLandscape, pages, elements, variables } =
      useDocumentStore.getState();
    const data = {
      projectName,
      preset,
      isLandscape,
      pages,
      elements,
      variables,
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
  }, []);

  const handlePrintToPDF = useCallback(() => {
    const { projectName, setSelectedElementIds } = useDocumentStore.getState();
    setSelectedElementIds([]);

    const originalTitle = document.title;
    document.title = projectName.trim() || 'Untitled';

    setIsPrinting(true);
    setTimeout(() => {
      window.print();
      setIsPrinting(false);
      document.title = originalTitle;
    }, 200);
  }, []);

  const handleExportPDFDirectly = useCallback(async () => {
    const { projectName, preset, isLandscape, pages, setSelectedElementIds } =
      useDocumentStore.getState();

    setExporting(true);
    setExportProgress('ページを画像化しています...');
    setSelectedElementIds([]);

    const cleanup = preparePrintCapture();
    try {
      const { mmWidth, mmHeight } = PRESETS[preset];
      const pdfW = isLandscape ? mmHeight : mmWidth;
      const pdfH = isLandscape ? mmWidth : mmHeight;

      const [html2canvas, { jsPDF }] = await Promise.all([loadHtml2Canvas(), import('jspdf')]);
      const pdf = new jsPDF({
        orientation: isLandscape ? 'landscape' : 'portrait',
        unit: 'mm',
        format: [pdfW, pdfH],
      });

      const pageContainers = document.querySelectorAll('.dtp-printable-page');
      const normalPages = pages.filter((p) => !p.isMaster);

      for (let i = 0; i < pageContainers.length; i++) {
        setExportProgress(`ページ ${i + 1} / ${pageContainers.length} を処理中...`);
        const el = pageContainers[i] as HTMLElement;

        const canvas = await html2canvas(el, {
          scale: 2.5,
          useCORS: true,
          logging: false,
          backgroundColor: normalPages[i]?.backgroundColor || '#ffffff',
        });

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
    } catch (e) {
      console.error('Direct PDF export failed:', e);
      alert(
        `PDFのエクスポート中にエラーが発生しました。\n${String(
          e instanceof Error ? e.message : e,
        )}`,
      );
    } finally {
      cleanup();
      setExporting(false);
      setExportProgress('');
    }
  }, []);

  const handleExportAsPNG = useCallback(async () => {
    const { projectName, pages, setSelectedElementIds } = useDocumentStore.getState();

    setExporting(true);
    setExportProgress('画像をレンダリング中...');
    setSelectedElementIds([]);

    const cleanup = preparePrintCapture();
    try {
      const pageContainers = document.querySelectorAll('.dtp-printable-page');
      const normalPages = pages.filter((p) => !p.isMaster);

      // Browsers can't write into a folder; each page is downloaded instead.
      const dir = isTauriRuntime()
        ? await open({ directory: true, title: 'PNG画像の保存先フォルダを選択' })
        : null;
      if (isTauriRuntime() && !dir) return;
      const html2canvas = await loadHtml2Canvas();

      for (let i = 0; i < pageContainers.length; i++) {
        setExportProgress(`ページ ${i + 1} / ${pageContainers.length} を処理中...`);
        const el = pageContainers[i] as HTMLElement;

        const canvas = await html2canvas(el, {
          scale: 2,
          useCORS: true,
          logging: false,
          backgroundColor: normalPages[i]?.backgroundColor || '#ffffff',
        });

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
      setExportProgress('保存が完了しました。');
    } catch (e) {
      console.error('PNG export failed:', e);
      alert(
        `PNG画像のエクスポート中にエラーが発生しました。\n${String(
          e instanceof Error ? e.message : e,
        )}`,
      );
    } finally {
      cleanup();
      setExporting(false);
      setExportProgress('');
    }
  }, []);

  return {
    exporting,
    exportProgress,
    isPrinting,
    handleExportJSON,
    handleImportJSON,
    handlePrintToPDF,
    handleExportPDFDirectly,
    handleExportAsPNG,
  };
}
