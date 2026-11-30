import type { ProficiencyState } from "../state/characterState";

export function skillBonus(
  abilityModifierValue: number,
  proficiencyState: ProficiencyState,
  jackOfAllTrades: boolean,
  proficiencyBonus: number,
): number {
  return abilityModifierValue + skillProficiencyPart(proficiencyState, jackOfAllTrades, proficiencyBonus);
}

function skillProficiencyPart(
  proficiencyState: ProficiencyState,
  jackOfAllTrades: boolean,
  proficiencyBonus: number,
): number {
  if (proficiencyState === "expert") return proficiencyBonus * 2;
  if (proficiencyState === "proficient") return proficiencyBonus;
  return jackOfAllTrades ? Math.floor(proficiencyBonus / 2) : 0;
}
