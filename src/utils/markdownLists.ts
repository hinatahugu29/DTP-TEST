interface OpenList {
  tag: 'ul' | 'ol';
  indent: number;
}

const LIST_ITEM_RE = /^(\s*)(?:([-*+])|(\d+)[.)])\s+(.*)$/;

export interface ListItem {
  indent: number;
  tag: 'ul' | 'ol';
  /** Number written in the source, for ordered items. */
  number?: number;
  text: string;
}

export const parseListItem = (line: string): ListItem | null => {
  const match = line.match(LIST_ITEM_RE);
  if (!match) return null;
  return {
    indent: match[1].replace(/\t/g, '    ').length,
    tag: match[2] ? 'ul' : 'ol',
    number: match[3] ? parseInt(match[3], 10) : undefined,
    text: match[4],
  };
};

/**
 * Emits nested <ul>/<ol> markup for a run of list items. Each <li> is left open
 * until the next item (or `close`), because a nested list belongs inside it.
 */
export class ListWriter {
  private open: OpenList[] = [];

  get isOpen(): boolean {
    return this.open.length > 0;
  }

  /** Markup for one item; `html` is its already rendered inline content. */
  add(item: ListItem, html: string): string {
    let out = '';
    // Leave the levels this item is no longer part of.
    while (this.open.length > 1 && item.indent < this.top.indent) out += this.closeTop();

    if (!this.isOpen || item.indent >= this.top.indent + 2) {
      out += this.openList(item);
    } else if (this.top.tag !== item.tag) {
      out += this.closeTop() + this.openList(item);
    } else {
      out += '</li>';
    }
    return `${out}<li>${html}`;
  }

  close(): string {
    let out = '';
    while (this.isOpen) out += this.closeTop();
    return out;
  }

  private get top(): OpenList {
    return this.open[this.open.length - 1];
  }

  private openList({ tag, indent, number }: ListItem): string {
    const nested = this.isOpen;
    this.open.push({ tag, indent });
    const marker = tag === 'ol' ? 'list-decimal' : 'list-disc';
    const margin = nested ? 'my-0.5' : 'my-1.5';
    // Keep the source numbering when a list resumes after other content.
    const start = tag === 'ol' && number !== undefined && number !== 1 ? ` start="${number}"` : '';
    return `<${tag} class="${marker} pl-5 ${margin} space-y-0.5"${start}>`;
  }

  private closeTop(): string {
    const list = this.open.pop();
    return list ? `</li></${list.tag}>` : '';
  }
}
