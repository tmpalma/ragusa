import type { FeatCombatReferenceOption } from "./featEffects";

export const FEAT_COMBAT_REFERENCE_INTRO_DEFAULT = "You gain the following benefits.";

export interface ParsedFeatDescriptionReference {
  intro: string;
  options: FeatCombatReferenceOption[];
  trailing?: string;
}

export interface FeatDescriptionMechanicsReference {
  intro?: string;
  options: FeatCombatReferenceOption[];
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function stripPrerequisite(text: string): string {
  return text.replace(/^Prerequisite:[^\n]*(?:\n\n)?/, "").trim();
}

function isColonHeader(block: string): boolean {
  const trimmed = block.trim();
  return trimmed.length > 0 && trimmed.length < 80 && /^[^:]+:$/.test(trimmed);
}

function isBoldOptionBlock(block: string): boolean {
  return /^\*\*[^*]+\*\*\.?\s/.test(block);
}

function isPipeTableBlock(block: string): boolean {
  if (!block.includes("|")) return false;
  const lines = block
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const pipeLines = lines.filter((line) => line.includes("|"));
  return pipeLines.length >= 2;
}

/** Every non-empty line is a pipe row (no title line above the header row). */
function isPurePipeTableBlock(block: string): boolean {
  if (!isPipeTableBlock(block)) return false;
  const lines = block
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.every((line) => line.includes("|"));
}

function isFeatTrailingTableBlock(block: string): boolean {
  return /\nSpell Slot Level\b/m.test(block) || (block.includes("|") && !isPipeTableBlock(block));
}

function parsePipeTableBlock(block: string): FeatCombatReferenceOption["table"] | null {
  const lines = block
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const pipeLines = lines.filter((line) => line.includes("|"));
  if (pipeLines.length < 2) return null;
  const [headerLine, ...dataLines] = pipeLines;
  const headers = headerLine.split("|").map((cell) => cell.trim());
  const rows = dataLines.map((line) => line.split("|").map((cell) => cell.trim()));
  return { headers, rows };
}

function parseBoldOption(block: string): { name: string; desc: string } | null {
  const match = /^\*\*([^*]+)\*\*\.?/.exec(block);
  if (!match) return null;
  const name = match[1].trim().replace(/\.$/, "");
  return { name, desc: block.slice(match[0].length).trim() };
}

function isOptionStart(block: string): boolean {
  return isBoldOptionBlock(block) || isColonHeader(block);
}

/** Turn markdown bullet ability lines into paragraph breaks for named-block parsing. */
function normalizeNamedAbilityBlocks(desc: string): string {
  return desc.replace(/\n- \*\*/g, "\n\n**");
}

function splitIntroAndLeadingTable(beforeFirstSection: string[]): {
  intro: string;
  leadingTable: FeatCombatReferenceOption["table"] | null;
} {
  const lastBlock = beforeFirstSection.at(-1);
  if (lastBlock === undefined || !isPurePipeTableBlock(lastBlock)) {
    return { intro: beforeFirstSection.join("\n\n").trim(), leadingTable: null };
  }
  return {
    intro: beforeFirstSection.slice(0, -1).join("\n\n").trim(),
    leadingTable: parsePipeTableBlock(lastBlock),
  };
}

/** Returns the next block index, or null when parsing should stop at this block. */
function consumePipeTableBlock(blocks: string[], index: number, options: FeatCombatReferenceOption[]): number | null {
  const block = blocks[index];
  const namedSectionsRemain = blocks.slice(index + 1).some(isOptionStart);
  if (!namedSectionsRemain && !isPurePipeTableBlock(block)) return null;
  const table = parsePipeTableBlock(block);
  if (!namedSectionsRemain) {
    if (table) options.push({ key: `trailing-table-${options.length}`, name: "", desc: "", table });
  } else if (table && options.length > 0) {
    options[options.length - 1] = { ...options[options.length - 1], table };
  }
  return index + 1;
}

function consumeColonHeader(blocks: string[], index: number, options: FeatCombatReferenceOption[]): number {
  const name = blocks[index].replace(/:$/, "").trim();
  const next = blocks[index + 1];
  if (!next || isOptionStart(next)) {
    options.push({ key: slugify(name), name, desc: "" });
    return index + 1;
  }
  options.push({ key: slugify(name), name, desc: next });
  return index + 2;
}

/** Returns the next block index, or null when parsing should stop at this block. */
function consumeReferenceBlock(blocks: string[], index: number, options: FeatCombatReferenceOption[]): number | null {
  const block = blocks[index];
  if (isPipeTableBlock(block)) return consumePipeTableBlock(blocks, index, options);
  if (isFeatTrailingTableBlock(block)) return null;

  const boldOption = parseBoldOption(block);
  if (boldOption) {
    options.push({ key: slugify(boldOption.name), ...boldOption });
    return index + 1;
  }
  if (isColonHeader(block)) return consumeColonHeader(blocks, index, options);

  const last = options.at(-1);
  if (!last) return null;
  last.desc = last.desc ? `${last.desc}\n\n${block}` : block;
  return index + 1;
}

export function parseFeatDescriptionReference(desc: string): ParsedFeatDescriptionReference | null {
  const blocks = stripPrerequisite(normalizeNamedAbilityBlocks(desc))
    .split(/\n\n+/)
    .map((block) => block.trim())
    .filter(Boolean);

  const start = blocks.findIndex(isOptionStart);
  if (start < 0) return null;

  const { intro, leadingTable } = splitIntroAndLeadingTable(blocks.slice(0, start));
  const options: FeatCombatReferenceOption[] = [];
  if (leadingTable) {
    options.push({ key: "leading-table", name: "", desc: "", table: leadingTable });
  }

  let index = start;
  while (index < blocks.length) {
    const next = consumeReferenceBlock(blocks, index, options);
    if (next === null) break;
    index = next;
  }

  if (options.length === 0) return null;

  const trailing = blocks.slice(index).join("\n\n").trim();

  return {
    intro: intro || FEAT_COMBAT_REFERENCE_INTRO_DEFAULT,
    options,
    ...(trailing ? { trailing } : {}),
  };
}

export function featDescriptionReference(
  catalogDesc: string,
  mechanics?: FeatDescriptionMechanicsReference | null,
): ParsedFeatDescriptionReference | null {
  if (mechanics) {
    return {
      intro: mechanics.intro ?? FEAT_COMBAT_REFERENCE_INTRO_DEFAULT,
      options: mechanics.options,
    };
  }

  return parseFeatDescriptionReference(catalogDesc);
}

export interface ParsedFeatReferenceTable {
  title: string;
  options: FeatCombatReferenceOption[];
}

/** Parses `1d20 | Effect` rows from feat catalog trailing text (Mythal Touched, etc.). */
export function parseFeatReferenceTable(trailing: string): ParsedFeatReferenceTable | null {
  const lines = trailing.split("\n").map((line) => line.trim()).filter(Boolean);
  if (lines.length < 2) return null;

  const headerIndex = lines.findIndex((line) => line.includes("|") && /effect/i.test(line));
  const resolvedHeaderIndex =
    headerIndex >= 0 ? headerIndex : lines.findIndex((line) => line.includes("|") && !/^\d/.test(line.split("|")[0] ?? ""));
  if (resolvedHeaderIndex < 0) return null;

  const title = resolvedHeaderIndex > 0 && !lines[resolvedHeaderIndex - 1].includes("|")
    ? lines[resolvedHeaderIndex - 1]
    : "";
  const dataLines = lines
    .slice(resolvedHeaderIndex + 1)
    .filter((line) => line.includes("|") && /^\d/.test(line.split("|")[0]?.trim() ?? ""));
  if (dataLines.length === 0) return null;

  const options = dataLines.map((line) => {
    const [roll, ...descParts] = line.split("|").map((part) => part.trim());
    return { key: slugify(roll), name: roll, desc: descParts.join(" | ") };
  });

  return { title, options };
}
