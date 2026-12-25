import { save } from '@tauri-apps/plugin-dialog';
import { writeFile } from '@tauri-apps/plugin-fs';

/** True when running inside the Tauri desktop shell (vs. a plain browser). */
export const isTauriRuntime = (): boolean =>
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/**
 * Turn a project name into a safe file name stem. Characters that are illegal
 * in file names — notably `/`, which would otherwise be read as a folder
 * separator (e.g. "学術用 CV / レジュメ") — are replaced.
 */
export const toFileStem = (projectName: string): string => {
  const stem = projectName
    .trim()
    .toLowerCase()
    .replace(/[\\/:*?"<>|\u0000-\u001f\s]+/g, '_')
    .replace(/^[_.]+|[_.]+$/g, '');
  return stem || 'untitled';
};

/** Browser fallback: hand the bytes to the browser's own download flow. */
export const downloadInBrowser = (fileName: string, data: BlobPart, mimeType: string): void => {
  const url = URL.createObjectURL(new Blob([data], { type: mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoke later: the download may not have started reading the URL yet.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

interface SaveTarget {
  fileName: string;
  filterName: string;
  extensions: string[];
  mimeType: string;
}

/**
 * Save one file: native save dialog in the desktop app, download in a browser.
 * `build` receives the chosen file name so callers can embed it in metadata.
 * Returns false when the user cancelled the dialog.
 */
export const saveSingleFile = async (
  target: SaveTarget,
  build: (fileName: string) => Uint8Array<ArrayBuffer>,
): Promise<boolean> => {
  if (!isTauriRuntime()) {
    downloadInBrowser(target.fileName, build(target.fileName), target.mimeType);
    return true;
  }
  const path = await save({
    defaultPath: target.fileName,
    filters: [{ name: target.filterName, extensions: target.extensions }],
  });
  if (!path) return false;
  await writeFile(path, build(path.split(/[\\/]/).pop() ?? target.fileName));
  return true;
};
