import { AMMO_TYPES, ARMOR, MAGIC_ITEMS, WEAPONS, findByKey } from "../data";
import type { AmmoType } from "../data/ammunitionStats";
import type { Character, CharacterWeapon } from "../state/characterState";
import { artificerCreatedItemLabel, listArtificerCreatedItemKeys } from "./artificerCreatedItems";
import { ammunitionRemaining, isThrownWeapon, weaponQuantity } from "./ammunition";
import { variantDisplayName } from "./genericVariantDisplay";
import { findGenericVariant } from "./genericVariantMatcher";

export interface OverviewGearNameFns {
  weaponName: (key: string) => string;
  armorName: (key: string) => string;
  /** Localized base + variant affixes; falls back to English JSON affixes when omitted. */
  variantGearName?: (baseName: string, variantKey?: string) => string;
  gearPickName: (key: string) => string;
  magicItemName: (key: string) => string;
  artificerCreatedItemName?: (key: string) => string;
  ammoTypeName: (type: AmmoType) => string;
  magicAmmoName?: (variantKey: string, ammoType: AmmoType) => string;
}

/** Optional magic ammunition stacks (slice 5); absent until implemented. */
export interface MagicAmmunitionStack {
  id: string;
  ammoType: AmmoType;
  variantKey: string;
  remaining: number;
}

type CharacterWithMagicAmmo = Character & {
  magicAmmunition?: MagicAmmunitionStack[];
};

function quantitySuffix(quantity: number): string {
  return quantity > 1 ? ` ×${quantity}` : "";
}

function gearVariantName(baseName: string, variantKey: string | undefined, names: OverviewGearNameFns): string {
  if (names.variantGearName) return names.variantGearName(baseName, variantKey);
  return variantDisplayName(baseName, findGenericVariant(variantKey));
}

function weaponLine(entry: CharacterWeapon, names: OverviewGearNameFns): string | null {
  const weapon = findByKey(WEAPONS, entry.key);
  if (!weapon) return null;
  const name = gearVariantName(names.weaponName(entry.key), entry.variantKey, names);
  const qty = isThrownWeapon(weapon) ? quantitySuffix(weaponQuantity(entry)) : "";
  return `${name}${qty}`;
}

function armorLines(character: Character, names: OverviewGearNameFns): string[] {
  return character.armor
    .filter((entry) => findByKey(ARMOR, entry.key))
    .map((entry) => gearVariantName(names.armorName(entry.key), entry.variantKey, names));
}

function adventuringGearLines(character: Character, names: OverviewGearNameFns): string[] {
  return character.adventuringGear.map((entry) => {
    const label = names.gearPickName(entry.key);
    return entry.quantity > 1 ? `${label} ×${entry.quantity}` : label;
  });
}

/** Attuned magic items not already listed as carried adventuring gear. */
function attunedItemLines(character: Character, names: OverviewGearNameFns): string[] {
  const carriedGearKeys = new Set(character.adventuringGear.map((entry) => entry.key));
  return character.attunedMagicItemKeys
    .filter((key) => !carriedGearKeys.has(key) && findByKey(MAGIC_ITEMS, key))
    .map((key) => names.magicItemName(key));
}

function artificerCreatedItemLines(character: Character, names: OverviewGearNameFns): string[] {
  return listArtificerCreatedItemKeys(character).map(
    (key) =>
      names.artificerCreatedItemName?.(key) ??
      artificerCreatedItemLabel(key, {
        magicItemName: names.magicItemName,
        variantName: (variantKey) => findGenericVariant(variantKey)?.name ?? variantKey,
        planName: (planKey) => planKey,
      }),
  );
}

function ammunitionLines(character: Character, names: OverviewGearNameFns): string[] {
  const plain = AMMO_TYPES.map((type) => ({ type, remaining: ammunitionRemaining(character.ammunitionRemaining, type) }))
    .filter(({ remaining }) => remaining > 0)
    .map(({ type, remaining }) => `${names.ammoTypeName(type)} ×${remaining}`);
  const magicStacks = (character as CharacterWithMagicAmmo).magicAmmunition ?? [];
  const magic = magicStacks
    .filter((stack) => stack.remaining > 0)
    .map((stack) => {
      const label = names.magicAmmoName ? names.magicAmmoName(stack.variantKey, stack.ammoType) : stack.variantKey;
      return `${label} ×${stack.remaining}`;
    });
  return [...plain, ...magic];
}

/** Flat owned-gear labels for the Overview tab, in stable display order. */
export function overviewGearLines(character: Character, names: OverviewGearNameFns): string[] {
  const weaponLines = character.weapons
    .map((entry) => weaponLine(entry, names))
    .filter((line): line is string => Boolean(line));
  return [
    ...weaponLines,
    ...armorLines(character, names),
    ...adventuringGearLines(character, names),
    ...attunedItemLines(character, names),
    ...artificerCreatedItemLines(character, names),
    ...character.inventoryItems.map((item) => item.name),
    ...ammunitionLines(character, names),
  ];
}
