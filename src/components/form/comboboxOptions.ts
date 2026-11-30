export interface ComboboxOption {
  key: string;
  label: string;
  disabled?: boolean;
  /** When set, the option is rendered inside an optgroup with this label. */
  group?: string;
}

/** Stable sort for select options by visible label (locale-aware). */
export function sortComboboxOptionsByLabel(
  options: ComboboxOption[],
  locale = "en",
): ComboboxOption[] {
  return [...options].sort((left, right) =>
    left.label.localeCompare(right.label, locale, { sensitivity: "base" }),
  );
}
