import localforage from 'localforage';
import type { PersistedProjectData } from '../store/useDocumentStore';

export interface RestorePointInfo {
  id: string;
  createdAt: string;
  reason: string;
  projectName: string;
  pageCount: number;
  elementCount: number;
}

const MAX_RESTORE_POINTS = 20;
const INDEX_KEY = 'index';

const store = localforage.createInstance({ name: 'dtp-web-designer', storeName: 'restorePoints' });

// Writes touch the index and the data separately, so run them one at a time.
let queue: Promise<unknown> = Promise.resolve();
const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
};

/** The latest saved document, to skip points that would be identical. */
let lastSaved: PersistedProjectData | null = null;

const isSameDocument = (a: PersistedProjectData, b: PersistedProjectData): boolean =>
  // Document state is immutable, so unchanged parts keep their reference.
  a.pages === b.pages &&
  a.elements === b.elements &&
  a.variables === b.variables &&
  a.textStyles === b.textStyles &&
  a.printSettings === b.printSettings &&
  a.preset === b.preset &&
  a.isLandscape === b.isLandscape &&
  a.projectName === b.projectName;

export const listRestorePoints = async (): Promise<RestorePointInfo[]> =>
  (await store.getItem<RestorePointInfo[]>(INDEX_KEY)) ?? [];

/** Returns false when nothing changed since the last restore point. */
export const saveRestorePoint = (data: PersistedProjectData, reason: string): Promise<boolean> =>
  enqueue(async () => {
    if (data.elements.length === 0 || (lastSaved && isSameDocument(lastSaved, data))) return false;

    // Merge records are often personal data; don't pile up copies of them.
    const { mergeData: _mergeData, ...document } = data;
    const info: RestorePointInfo = {
      id: `rp-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      createdAt: new Date().toISOString(),
      reason,
      projectName: data.projectName,
      pageCount: data.pages.filter((p) => !p.isMaster).length,
      elementCount: data.elements.length,
    };
    await store.setItem(info.id, document);
    const points = [info, ...(await listRestorePoints())];
    await store.setItem(INDEX_KEY, points.slice(0, MAX_RESTORE_POINTS));
    lastSaved = data;
    for (const old of points.slice(MAX_RESTORE_POINTS)) await store.removeItem(old.id);
    return true;
  });

export const loadRestorePoint = (id: string): Promise<PersistedProjectData | null> =>
  store.getItem<PersistedProjectData>(id);

export const deleteRestorePoint = (id: string): Promise<void> =>
  enqueue(async () => {
    await store.setItem(INDEX_KEY, (await listRestorePoints()).filter((p) => p.id !== id));
    await store.removeItem(id);
    lastSaved = null;
  });
