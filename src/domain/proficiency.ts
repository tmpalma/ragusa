export function proficiencyBonusForLevel(characterLevel: number): number {
  return Math.ceil(characterLevel / 4) + 1;
}
