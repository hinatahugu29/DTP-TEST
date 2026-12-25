import React from 'react';
import { DocumentVariables, DTPElement, Page } from '../types';
import { getRenderElementsForPage } from '../utils/masterPages';
import { SheetLayout } from '../utils/printLayout';
import { useThreadSlices } from '../hooks/useThreadSlices';
import { sliceKey } from '../utils/threadLayout';
import { ElementContent } from './ElementContent';

/**
 * Crop marks in the Japanese style: at each corner one line for the cut edge
 * and one for the bleed edge, plus centre marks on all four sides.
 */
const CropMarks: React.FC<{ sheet: SheetLayout }> = ({ sheet }) => {
  const { sheetW, sheetH, offset, marks } = sheet;
  const length = marks - 4;
  const along = (size: number) => [
    ...new Set([marks, offset, size / 2, size - offset, size - marks]),
  ];
  const line = (key: string, style: React.CSSProperties) => (
    <div key={key} style={{ position: 'absolute', backgroundColor: '#000000', ...style }} />
  );
  return (
    <>
      {along(sheetW).flatMap((x) => [
        line(`t${x}`, { left: x - 0.25, top: 0, width: 0.5, height: length }),
        line(`b${x}`, { left: x - 0.25, bottom: 0, width: 0.5, height: length }),
      ])}
      {along(sheetH).flatMap((y) => [
        line(`l${y}`, { top: y - 0.25, left: 0, height: 0.5, width: length }),
        line(`r${y}`, { top: y - 0.25, right: 0, height: 0.5, width: length }),
      ])}
    </>
  );
};

interface PrintDeckProps {
  pages: Page[];
  elements: DTPElement[];
  sheet: SheetLayout;
  cropMarks: boolean;
  /** One copy of the document is laid out per record. */
  records: (DocumentVariables | undefined)[];
  visible: boolean;
}

/** Print-ready pages for vector PDF printing and raster capture. */
export const PrintDeck: React.FC<PrintDeckProps> = ({
  pages,
  elements,
  sheet,
  cropMarks,
  records,
  visible,
}) => {
  const slices = useThreadSlices(elements, pages, records, true);
  const normalPages = pages.filter((p) => !p.isMaster);
  const lastSheet = records.length * normalPages.length - 1;
  const { pageW, pageH, sheetW, sheetH, bleed, marks } = sheet;

  return (
    <>
      {/* The paper must match the sheet exactly: with the browser's default
          paper and margins every page spills over onto an extra blank sheet. */}
      <style>{`@page { size: ${sheetW}px ${sheetH}px; margin: 0; }`}</style>
      <div id="dtp-print-container" className={visible ? 'block' : 'hidden'}>
        {records.flatMap((record, recordIndex) =>
          normalPages.map((page, idx) => {
            const isLast = recordIndex * normalPages.length + idx === lastSheet;
            return (
              <div
                key={`print-${recordIndex}-${page.id}`}
                className="dtp-printable-page"
                style={{
                  width: `${sheetW}px`,
                  height: `${sheetH}px`,
                  backgroundColor: marks > 0 ? '#ffffff' : page.backgroundColor,
                  pageBreakAfter: isLast ? 'avoid' : 'always',
                  breakAfter: isLast ? 'avoid' : 'page',
                  position: 'relative',
                  overflow: 'hidden',
                }}
              >
                {/* Everything up to the bleed edge */}
                <div
                  style={{
                    position: 'absolute',
                    left: marks,
                    top: marks,
                    width: pageW + bleed * 2,
                    height: pageH + bleed * 2,
                    backgroundColor: page.backgroundColor,
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{ position: 'absolute', left: bleed, top: bleed, width: pageW, height: pageH }}
                  >
                    {getRenderElementsForPage(page, pages, elements).map((el) => (
                      <div
                        key={`print-el-${el.id}`}
                        style={{
                          position: 'absolute',
                          left: `${el.x}px`,
                          top: `${el.y}px`,
                          width: `${el.width}px`,
                          height: `${el.height}px`,
                          transform: `rotate(${el.rotation}deg)`,
                          opacity: el.opacity,
                          boxSizing: 'border-box',
                        }}
                      >
                        <ElementContent
                          element={el}
                          pageIndex={idx + 1}
                          totalPages={normalPages.length}
                          pageName={page.name}
                          recordVariables={record}
                          allElements={elements}
                          slice={slices[recordIndex]?.get(sliceKey(page.id, el.id))}
                          isPrint
                        />
                      </div>
                    ))}
                  </div>
                </div>
                {cropMarks && <CropMarks sheet={sheet} />}
              </div>
            );
          }),
        )}
      </div>
    </>
  );
};
