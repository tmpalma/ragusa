import type { TranslateFn } from "../../i18n/LocaleContext";

/** "Requires attunement" label for a magic item, including its note when present. */
export function attunementLabel(
  item: { requiresAttunement: boolean; attuneNote?: string },
  t: TranslateFn,
): string | null {
  if (!item.requiresAttunement) return null;
  return item.attuneNote ? `${t("equipment.attunement")} (${item.attuneNote})` : t("equipment.attunement");
}
