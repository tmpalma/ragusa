/** Whether a group label token already names the combobox (exactly, plural, or as a longer word). */
function tokenNamesCombobox(token: string, combo: string): boolean {
  if (token === combo || token === `${combo}s`) return true;
  if (token.endsWith("s") && token.slice(0, -1) === combo) return true;
  return token.length > combo.length && token.startsWith(combo);
}

/**
 * Whether the combobox label repeats the group label, so it can be hidden visually
 * (for example "Cantrip" under "Choose cantrips (2 of 3)").
 */
export function shouldHideComboboxLabel(groupLabel: string, comboboxLabel: string): boolean {
  const group = groupLabel.trim().toLowerCase();
  const combo = comboboxLabel.trim().toLowerCase();
  if (!combo) return true;
  if (!group) return false;
  if (group === combo || group.startsWith(combo)) return true;

  const tokens = group.replace(/[()/—–-]/g, " ").split(/\s+/).filter(Boolean);
  if (tokens.some((token) => tokenNamesCombobox(token, combo))) return true;

  const firstToken = tokens[0];
  return Boolean(firstToken && combo.startsWith(firstToken) && firstToken.length >= 4);
}
