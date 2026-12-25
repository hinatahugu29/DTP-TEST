import { useMemo, useSyncExternalStore } from 'react';
import { useDocumentStore } from '../store/useDocumentStore';
import { DocumentVariables, DTPElement, Page } from '../types';
import { fitText, getFontsVersion, subscribeToFonts } from '../utils/textBox';
import { layoutThreads, ThreadSlices } from '../utils/threadLayout';

/** A document without merge data is laid out once. */
export const SINGLE_COPY: (DocumentVariables | undefined)[] = [undefined];

/** Which part of each threaded text every frame shows, once per merge record. */
export const useThreadSlices = (
  elements: DTPElement[],
  pages: Page[],
  records = SINGLE_COPY,
  isPrint = false,
): ThreadSlices[] => {
  const projectName = useDocumentStore((s) => s.projectName);
  const customVariables = useDocumentStore((s) => s.variables);
  const showVariablePreview = useDocumentStore((s) => s.showVariablePreview);
  const previewRecord = useDocumentStore((s) => s.mergeData?.records[s.mergePreviewIndex]);
  const fontsVersion = useSyncExternalStore(subscribeToFonts, getFontsVersion);
  const resolve = isPrint || showVariablePreview;

  return useMemo(
    () =>
      records.map((record) =>
        layoutThreads(
          elements,
          {
            pages,
            projectName,
            customVariables,
            recordVariables: record ?? previewRecord,
            resolve,
          },
          (frame, text) => fitText(frame, elements, text),
        ),
      ),
    // fontsVersion: measurements change once a font has loaded.
    [elements, pages, records, projectName, customVariables, previewRecord, resolve, fontsVersion],
  );
};
