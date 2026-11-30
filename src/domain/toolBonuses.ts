import { toolAbility, type ToolId } from "../data/toolStats";
import type { AbilityId } from "../data/types";

export function toolBonus(
  abilityModifiers: Record<AbilityId, number>,
  proficiencyBonus: number,
  toolId: ToolId,
): number {
  return abilityModifiers[toolAbility(toolId)] + proficiencyBonus;
}
