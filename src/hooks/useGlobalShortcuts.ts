import { useEffect } from 'react';
import { useDocumentStore } from '../store/useDocumentStore';
import { createDefaultElement } from '../registry/elementRegistry';
import { getPageDimensions } from '../utils/geometry';
import { isDtpClipboardPayload } from '../utils/aiClipboard';

const isTypingInField = () => {
  const activeTag = document.activeElement?.tagName;
  return (
    activeTag === 'INPUT' ||
    activeTag === 'TEXTAREA' ||
    document.activeElement?.getAttribute('contenteditable') === 'true'
  );
};

/**
 * Registers global editor interaction handlers:
 * - Mouse-wheel adjustment on numeric/range inputs
 * - Copy / paste of elements, and OS clipboard image paste (replace selected
 *   image or insert new)
 * - Global keyboard shortcuts (Delete, Duplicate, Undo, Redo, Group, Select All, Fullscreen)
 */
export function useGlobalShortcuts(
  onToggleFullscreen: () => void,
  onPrint: () => void,
  onPasteDtpText?: (rawText: string) => void,
) {
  // 1. Mouse-wheel over number/range inputs
  useEffect(() => {
    const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    const onWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement;
      if (!(target instanceof HTMLInputElement)) return;
      if (target.type !== 'number' && target.type !== 'range') return;
      if (target.disabled || target.readOnly) return;

      e.preventDefault();
      const step = parseFloat(target.step) || 1;
      const dir = e.deltaY < 0 ? 1 : -1;
      let next = (parseFloat(target.value) || 0) + dir * step;
      if (target.min !== '') next = Math.max(parseFloat(target.min), next);
      if (target.max !== '') next = Math.min(parseFloat(target.max), next);
      next = parseFloat(next.toFixed(4));

      valueSetter?.call(target, String(next));
      target.dispatchEvent(new Event('input', { bubbles: true }));
    };
    document.addEventListener('wheel', onWheel, { passive: false });
    return () => document.removeEventListener('wheel', onWheel);
  }, []);

  // 2. Copy / paste. Uses the clipboard events rather than keydown so the OS
  // clipboard decides what Ctrl+V means: an image copied in another app after
  // copying an element pastes the image, and vice versa.
  useEffect(() => {
    const handleCopy = (e: ClipboardEvent) => {
      if (isTypingInField() || !e.clipboardData) return;
      const state = useDocumentStore.getState();
      if (state.selectedElementIds.length === 0) return;
      e.preventDefault();
      state.copySelected();
      const text = useDocumentStore.getState().copiedElements.map((el) => el.text).filter(Boolean).join('\n\n');
      e.clipboardData.setData('text/plain', text || 'DTP Web Designer');
    };

    const handlePaste = (e: ClipboardEvent) => {
      if (isTypingInField()) return;

      const imageItem = Array.from(e.clipboardData?.items ?? []).find(
        (it) => it.kind === 'file' && it.type.startsWith('image/'),
      );
      const file = imageItem?.getAsFile();
      if (!file) {
        const plainText = e.clipboardData?.getData('text/plain') ?? '';
        if (onPasteDtpText && plainText && isDtpClipboardPayload(plainText)) {
          e.preventDefault();
          onPasteDtpText(plainText);
          return;
        }
        const state = useDocumentStore.getState();
        if (state.copiedElements.length > 0) {
          e.preventDefault();
          state.pasteCopied();
        }
        return;
      }

      e.preventDefault();
      const reader = new FileReader();
      reader.onload = (ev) => {
        const dataUrl = ev.target?.result;
        if (typeof dataUrl !== 'string') return;

        const state = useDocumentStore.getState();
        const selected = state.elements.filter((el) => state.selectedElementIds.includes(el.id));
        if (selected.length === 1 && selected[0].type === 'image' && !selected[0].locked) {
          state.updateElement(selected[0].id, { imageUrl: dataUrl });
          return;
        }

        const img = new Image();
        img.onload = () => {
          const current = useDocumentStore.getState();
          const { width: pageWidth, height: pageHeight } = getPageDimensions(
            current.preset,
            current.isLandscape,
          );
          const maxDim = 420;
          const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
          const elW = Math.max(40, Math.round(img.naturalWidth * scale));
          const elH = Math.max(40, Math.round(img.naturalHeight * scale));

          const newElement = createDefaultElement({
            type: 'image',
            pageId: current.activePageId,
            pageWidth,
            pageHeight,
            snapToGrid: current.snapToGrid,
            overrides: {
              width: elW,
              height: elH,
              padding: 0,
              imageUrl: dataUrl,
            },
          });
          current.insertElement(newElement);
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    };

    document.addEventListener('copy', handleCopy);
    document.addEventListener('paste', handlePaste);
    return () => {
      document.removeEventListener('copy', handleCopy);
      document.removeEventListener('paste', handlePaste);
    };
  }, [onPasteDtpText]);

  // 3. Global keyboard shortcuts
  useEffect(() => {
    const handleGlobalKeys = (e: KeyboardEvent) => {
      // Also while typing: the browser's own print would skip the preparation
      // that lays out every merge record.
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        onPrint();
        return;
      }
      if (isTypingInField()) return;

      const state = useDocumentStore.getState();
      const key = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;

      if ((e.key === 'Delete' || e.key === 'Backspace') && state.selectedElementIds.length > 0) {
        e.preventDefault();
        state.deleteElements(state.selectedElementIds);
      }

      if (mod && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        state.undo();
      }

      if (mod && (key === 'y' || (key === 'z' && e.shiftKey))) {
        e.preventDefault();
        state.redo();
      }

      if (e.key === 'F11') {
        e.preventDefault();
        onToggleFullscreen();
      }

      if (mod && key === 'd' && state.selectedElementIds.length > 0) {
        e.preventDefault();
        state.duplicateSelected();
      }

      if (mod && key === 'g') {
        e.preventDefault();
        if (e.shiftKey) {
          state.ungroupElements();
        } else {
          state.groupElements();
        }
      }

      if (mod && key === 'a') {
        e.preventDefault();
        state.selectAllOnActivePage();
      }
    };

    window.addEventListener('keydown', handleGlobalKeys);
    return () => window.removeEventListener('keydown', handleGlobalKeys);
  }, [onToggleFullscreen, onPrint]);
}
