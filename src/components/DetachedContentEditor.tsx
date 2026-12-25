import React, { useEffect } from 'react';
import { useDocumentStore } from '../store/useDocumentStore';
import { closeEditorWindow, getEditorWindow, openEditorWindow } from '../utils/editorWindow';
import { getThreadOf } from '../utils/threads';
import { EDITOR_TITLES, FloatingContentEditor } from './inspector/FloatingContentEditor';

/** Show an element's content editor in its own window. Call it from a click. */
export const openDetachedEditor = (elementId: string): boolean => {
  if (!openEditorWindow()) {
    alert('別ウィンドウを開けませんでした。ブラウザーで使っている場合は、ポップアップを許可してください。');
    return false;
  }
  useDocumentStore.getState().setDetachedEditorId(elementId);
  return true;
};

/**
 * The editor in its own window. It belongs to the app rather than to the
 * inspector, so it stays with its element whatever is selected meanwhile.
 */
export const DetachedContentEditor: React.FC = () => {
  const elementId = useDocumentStore((s) => s.detachedEditorId);
  const setElementId = useDocumentStore((s) => s.setDetachedEditorId);
  const elements = useDocumentStore((s) => s.elements);
  const updateElement = useDocumentStore((s) => s.updateElement);
  const element = elements.find((el) => el.id === elementId);
  const title = element && EDITOR_TITLES[element.type];
  const isOpen = elementId !== null;

  useEffect(() => {
    if (!isOpen) return;
    const target = getEditorWindow();
    const forget = () => setElementId(null);
    target?.addEventListener('pagehide', forget);
    window.addEventListener('pagehide', closeEditorWindow);
    // In case the window goes away without telling.
    const timer = setInterval(() => {
      if (!getEditorWindow()) forget();
    }, 1000);
    return () => {
      target?.removeEventListener('pagehide', forget);
      window.removeEventListener('pagehide', closeEditorWindow);
      clearInterval(timer);
    };
  }, [isOpen, setElementId]);

  useEffect(() => {
    if (!isOpen) closeEditorWindow();
    // The element was deleted, or its creation undone.
    else if (!title) setElementId(null);
    else getEditorWindow()!.document.title = `${title} - DTP Web Designer`;
  }, [isOpen, title, setElementId]);

  const target = getEditorWindow();
  if (!element || !title || !target) return null;
  return (
    <FloatingContentEditor
      key={element.id}
      // A linked frame edits the text of its whole thread.
      element={
        element.type === 'text'
          ? { ...element, text: getThreadOf(elements, element.id)[0].text }
          : element
      }
      onUpdate={(updates) => updateElement(element.id, updates)}
      onClose={() => setElementId(null)}
      ownWindow={target}
    />
  );
};
