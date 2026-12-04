import { describe, expect, it } from "vitest";
import { shouldHideComboboxLabel } from "./comboboxLabelVisibility";

describe("shouldHideComboboxLabel", () => {
  it.each([
    ["Choose cantrips (2 of 3)", "Cantrip", true],
    ["Cantrip", "cantrip", true],
    ["Spellbook (4 of 6)", "Spell", true],
    ["Tools — pick 1", "tool", true],
    ["Choose weapons", "weapon", true],
    ["Adventuring gear (3)", "Adventuring gear item", true],
    ["Pet (3)", "Petition", false],
    ["Armor", "Shield", false],
    ["Skills", "", true],
    ["", "Skill", false],
    ["Weapon mastery", "Weapons", true],
  ])("group %j, combobox %j → %s", (group, combo, expected) => {
    expect(shouldHideComboboxLabel(group, combo)).toBe(expected);
  });
});
