import React from 'react';
import { splitTextRuns } from '../utils/japaneseText';

/** Plain text with ruby (｜漢字《かんじ》) and, when vertical, upright digit pairs. */
export const TextContent: React.FC<{ text: string; vertical?: boolean }> = ({ text, vertical }) => (
  <>
    {splitTextRuns(text, vertical).map((run, i) => {
      if (run.kind === 'ruby') {
        return (
          <ruby key={i}>
            {run.base}
            <rt>{run.ruby}</rt>
          </ruby>
        );
      }
      if (run.kind === 'upright') {
        return (
          <span key={i} style={{ textCombineUpright: 'all' }}>
            {run.text}
          </span>
        );
      }
      return <React.Fragment key={i}>{run.text}</React.Fragment>;
    })}
  </>
);
