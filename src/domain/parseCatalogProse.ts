export type ProseInline =
  | { type: "text"; text: string }
  | { type: "strong"; inlines: ProseInline[] }
  | { type: "em"; inlines: ProseInline[] };

export type ProseBlock =
  | { type: "paragraph"; inlines: ProseInline[] }
  | { type: "list"; items: ProseInline[][] };

function isEmphasisMarkerAt(text: string, index: number): boolean {
  return text.startsWith("**", index) || (text[index] === "*" && text[index + 1] !== "*");
}

/** A closed `**strong**` or `*em*` run starting at `index`, or null when none is closed. */
function parseDelimitedAt(text: string, index: number): { inline: ProseInline; next: number } | null {
  const strong = text.startsWith("**", index);
  if (!strong && !isEmphasisMarkerAt(text, index)) return null;
  const marker = strong ? "**" : "*";
  const end = text.indexOf(marker, index + marker.length);
  if (end === -1) return null;
  const inlines = parseInlines(text.slice(index + marker.length, end));
  return { inline: { type: strong ? "strong" : "em", inlines }, next: end + marker.length };
}

function plainTextEnd(text: string, index: number): number {
  let end = index;
  while (end < text.length && !isEmphasisMarkerAt(text, end)) end += 1;
  // An unclosed marker is kept as a one-character text run.
  return end > index ? end : index + 1;
}

export function parseInlines(text: string): ProseInline[] {
  const result: ProseInline[] = [];
  let index = 0;
  while (index < text.length) {
    const delimited = parseDelimitedAt(text, index);
    if (delimited) {
      result.push(delimited.inline);
      index = delimited.next;
      continue;
    }
    const end = plainTextEnd(text, index);
    result.push({ type: "text", text: text.slice(index, end) });
    index = end;
  }
  return result;
}

export function parseCatalogProse(source: string): ProseBlock[] {
  const trimmed = source.trim();
  if (!trimmed) return [];

  const chunks = trimmed.split(/\n\n+/);
  const blocks: ProseBlock[] = [];

  for (const chunk of chunks) {
    const lines = chunk.split("\n");
    const nonempty = lines.map((line) => line.trimEnd()).filter((line) => line.length > 0);
    const isList = nonempty.length > 0 && nonempty.every((line) => line.startsWith("- "));

    if (isList) {
      blocks.push({
        type: "list",
        items: nonempty.map((line) => parseInlines(line.slice(2).trimStart())),
      });
      continue;
    }

    blocks.push({
      type: "paragraph",
      inlines: parseInlines(nonempty.join(" ")),
    });
  }

  return blocks;
}