import { invoke } from '@tauri-apps/api/core';
import { isTauriRuntime } from './fileOutput';

/**
 * The content editor's own window. It is opened with window.open so that it
 * shares this page's JavaScript: React renders into it through a portal, and
 * the document needs no copying back and forth.
 */
const SIZE = { width: 900, height: 640 };

let editorWindow: Window | null = null;
let stopCopyingStyles = () => {};

export const getEditorWindow = (): Window | null =>
  editorWindow && !editorWindow.closed ? editorWindow : null;

const copyStyles = (target: Document) => {
  const copies = new Map<Node, Node>();
  const add = (node: Node) => {
    const isStyle = node instanceof HTMLStyleElement;
    if (!isStyle && !(node instanceof HTMLLinkElement && node.rel === 'stylesheet')) return;
    const copy = target.importNode(node, true);
    // The new document has no address of its own to resolve relative links with.
    if (node instanceof HTMLLinkElement) (copy as HTMLLinkElement).href = node.href;
    copies.set(node, copy);
    target.head.append(copy);
  };
  document.head.childNodes.forEach(add);

  // Some styles arrive later, along with the code that needs them.
  const observer = new MutationObserver((changes) => {
    for (const change of changes) {
      change.addedNodes.forEach(add);
      change.removedNodes.forEach((node) => {
        (copies.get(node) as ChildNode | undefined)?.remove();
        copies.delete(node);
      });
    }
  });
  observer.observe(document.head, { childList: true });
  stopCopyingStyles = () => observer.disconnect();
};

/**
 * Open the window, or bring it to the front. Must be called from a click or key
 * press, or a browser blocks it. Returns whether there is a window to use.
 */
export const openEditorWindow = (): boolean => {
  const existing = getEditorWindow();
  if (existing) {
    existing.focus();
    return true;
  }
  // Over the middle of the app, wherever that is on the screen.
  const left = Math.round(window.screenX + (window.outerWidth - SIZE.width) / 2);
  const top = Math.round(window.screenY + (window.outerHeight - SIZE.height) / 2);
  const opened = window.open(
    'about:blank',
    '_blank',
    `popup,width=${SIZE.width},height=${SIZE.height},left=${left},top=${top}`,
  );
  if (!opened) return false;

  editorWindow = opened;
  const doc = opened.document;
  doc.documentElement.lang = document.documentElement.lang;
  doc.documentElement.className = document.documentElement.className;
  // Dark from the start, before the styles have loaded.
  doc.body.style.cssText = 'margin:0;background:#020617';
  copyStyles(doc);
  return true;
};

export const closeEditorWindow = () => {
  if (!editorWindow) return;
  stopCopyingStyles();
  if (isTauriRuntime()) void invoke('close_editor_window');
  else editorWindow.close();
  editorWindow = null;
};
