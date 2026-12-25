import localforage from 'localforage';
import { DocumentVariables, DTPElement, Page, PagePreset, TextStyle } from '../types';

// Autosave moved from localStorage (~5MB, easily blown by base64 images) to
// IndexedDB (localforage default driver), which comfortably holds hundreds of
// MB. Same storage key as before so this is a drop-in replacement.
export const STORAGE_KEY = 'dtp_designer_project_v1';

const store = localforage.createInstance({
  name: 'dtp-web-designer',
  storeName: 'projects',
});

export const loadProject = async (): Promise<unknown | null> => {
  return store.getItem(STORAGE_KEY);
};

export const saveProject = async (data: unknown): Promise<void> => {
  await store.setItem(STORAGE_KEY, data);
};

/**
 * One-time migration for users who autosaved under the old localStorage-based
 * scheme. Reads the legacy key (if present and IndexedDB is still empty),
 * writes it into IndexedDB, then removes the legacy key so it isn't re-read.
 */
export const migrateLegacyLocalStorage = async (): Promise<unknown | null> => {
  const legacyRaw = window.localStorage.getItem(STORAGE_KEY);
  if (!legacyRaw) return null;

  try {
    const parsed = JSON.parse(legacyRaw);
    await store.setItem(STORAGE_KEY, parsed);
    window.localStorage.removeItem(STORAGE_KEY);
    return parsed;
  } catch (e) {
    console.error('Failed to migrate legacy localStorage project:', e);
    return null;
  }
};

// User-saved templates: snapshots of a full document (pages + elements) the
// user can name and reload into any project later, distinct from the
// built-in TEMPLATES catalog in utils/templates.ts.
export interface UserTemplate {
  id: string;
  name: string;
  createdAt: string;
  preset: PagePreset;
  isLandscape: boolean;
  pages: Page[];
  elements: DTPElement[];
  variables?: DocumentVariables;
  textStyles?: TextStyle[];
}

const USER_TEMPLATES_KEY = 'dtp_user_templates_v1';

const templateStore = localforage.createInstance({
  name: 'dtp-web-designer',
  storeName: 'userTemplates',
});

export const loadUserTemplates = async (): Promise<UserTemplate[]> => {
  const data = await templateStore.getItem<UserTemplate[]>(USER_TEMPLATES_KEY);
  return data ?? [];
};

export const saveUserTemplates = async (templates: UserTemplate[]): Promise<void> => {
  await templateStore.setItem(USER_TEMPLATES_KEY, templates);
};
