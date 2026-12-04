import { ARMOR, WEAPONS, findByKey } from "../../data";
import type { StorableItemRef } from "../../domain/itemContainers";
import { resolveEquipmentPick } from "../../domain/equipmentPicks";
import type { Character } from "../../state/characterState";
import type { useLocale } from "../../i18n/LocaleContext";

function gearRefLabel(
  key: string,
  character: Character,
  tEntity: ReturnType<typeof useLocale>["tEntity"],
): string {
  const resolved = resolveEquipmentPick(key);
  if (!resolved || resolved.kind === "homebrew") return key;
  const prefix = resolved.kind === "gear" ? "catalog.adventuringGear" : "catalog.magicItems";
  const name = tEntity(prefix, key, "name", resolved.item.name);
  const entry = character.adventuringGear.find((row) => row.key === key);
  return entry && entry.quantity > 1 ? `${name} ×${entry.quantity}` : name;
}

function weaponRefLabel(
  id: string,
  tEntity: ReturnType<typeof useLocale>["tEntity"],
  character: Character,
): string {
  const weapon = character.weapons.find((row) => row.id === id);
  if (!weapon) return id;
  const data = findByKey(WEAPONS, weapon.key);
  return tEntity("catalog.weapons", weapon.key, "name", data?.name ?? weapon.key);
}

function armorRefLabel(
  id: string,
  tEntity: ReturnType<typeof useLocale>["tEntity"],
  character: Character,
): string {
  const armor = character.armor.find((row) => row.id === id);
  if (!armor) return id;
  const data = findByKey(ARMOR, armor.key);
  return tEntity("catalog.armor", armor.key, "name", data?.name ?? armor.key);
}

export function storableItemLabel(
  ref: StorableItemRef,
  tEntity: ReturnType<typeof useLocale>["tEntity"],
  character: Character,
): string {
  const kind = ref.split(":")[0];
  if (kind === "gear") return gearRefLabel(ref.slice("gear:".length), character, tEntity);
  if (kind === "weapon") return weaponRefLabel(ref.slice("weapon:".length), tEntity, character);
  if (kind === "armor") return armorRefLabel(ref.slice("armor:".length), tEntity, character);
  if (kind === "misc") {
    const id = ref.slice("misc:".length);
    return character.inventoryItems.find((row) => row.id === id)?.name ?? id;
  }
  const id = ref.slice("magicAmmo:".length);
  const stack = character.magicAmmunition.find((row) => row.id === id);
  return stack ? `${stack.ammoType} (${stack.variantKey})` : id;
}