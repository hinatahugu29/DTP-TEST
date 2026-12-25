export type TextRun =
  | { kind: 'text'; text: string }
  | { kind: 'ruby'; base: string; ruby: string }
  /** Two digits or marks set upright side by side in vertical text (縦中横). */
  | { kind: 'upright'; text: string };

// Aozora Bunko notation, with the bar required: a bare 《…》 is also used as an
// ordinary pair of brackets and must not change meaning in existing documents.
export const RUBY_RE = /｜([^｜《》\n]+)《([^《》\n]+)》/g;

const UPRIGHT_RE = /(?<![0-9A-Za-z.,!?])(?:\d{2}|[!?]{2})(?![0-9A-Za-z.,!?])/g;

const splitUpright = (text: string): TextRun[] => {
  const runs: TextRun[] = [];
  let last = 0;
  for (const match of text.matchAll(UPRIGHT_RE)) {
    if (match.index > last) runs.push({ kind: 'text', text: text.slice(last, match.index) });
    runs.push({ kind: 'upright', text: match[0] });
    last = match.index + match[0].length;
  }
  if (last < text.length) runs.push({ kind: 'text', text: text.slice(last) });
  return runs;
};

export const splitTextRuns = (text: string, vertical = false): TextRun[] => {
  const plain = (part: string): TextRun[] =>
    part === '' ? [] : vertical ? splitUpright(part) : [{ kind: 'text', text: part }];
  const runs: TextRun[] = [];
  let last = 0;
  for (const match of text.matchAll(RUBY_RE)) {
    runs.push(...plain(text.slice(last, match.index)), {
      kind: 'ruby',
      base: match[1],
      ruby: match[2],
    });
    last = match.index + match[0].length;
  }
  runs.push(...plain(text.slice(last)));
  return runs;
};
