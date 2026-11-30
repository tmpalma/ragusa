import type { SpellListMode } from "../../data/types";
import type { SpellPickLimits } from "../../domain/spellSelection";
import type { SpellcastingSummary } from "../../domain/spellcasting";

export function classSpellPickSectionHasContent(
  limits: SpellPickLimits,
  summary: SpellcastingSummary | null,
  listMode: SpellListMode | null,
  hasSubclassSpellcasting: boolean,
): boolean {
  return (
    summary != null &&
    (listMode != null || hasSubclassSpellcasting) &&
    (limits.cantripSlots > 0 ||
      limits.spellSlots > 0 ||
      (listMode === "spellbook" && limits.spellbookSlots > 0))
  );
}
