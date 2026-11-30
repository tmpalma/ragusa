
export function computeInitiative(
  dexModifier: number,
  initiativeAddProficiency: boolean,
  proficiencyBonus: number,
  extraBonus = 0,
): number {
  const featBonus = initiativeAddProficiency ? proficiencyBonus : 0;
  return dexModifier + featBonus + extraBonus;
}
