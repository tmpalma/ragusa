import { ARMOR, WEAPONS, findByKey } from "../data";
import { AMMUNITION_STATS, type AmmoType } from "../data/ammunitionStats";
import type { ContainerAcceptRule, ContainerSpec } from "../data/types";
import type { AdventuringGearEntry } from "./adventuringGear";
import type {
  Character,
  CharacterArmor,
  CharacterWeapon,
  InventoryItem,
  MagicAmmunitionStack,
} from "../state/characterState";
import {
  ammunitionRemaining,
  magicAmmoStackRemaining,
  weaponCarriedWeightLb,
  weaponQuantity,
} from "./ammunition";
import { adventuringGearEntryWeightLb } from "./gearPacks";
import { resolveEquipmentPick } from "./equipmentPicks";

export const MAP_OR_SCROLL_CASE_KEY = "map-or-scroll-case";

export type StorableItemRef =
  | `gear:${string}`
  | `weapon:${string}`
  | `armor:${string}`
  | `misc:${string}`
  | `magicAmmo:${string}`;

export interface AmmunitionStoredEntry {
  ammoType: AmmoType;
  containerKey: string;
  count: number;
}

export interface OwnedContainer {
  key: string;
  quantity: number;
  spec: ContainerSpec;
}

export interface ContainerSlotFill {
  ruleIndex: number;
  used: number;
  max: number;
  hardFull: boolean;
}

export interface ContainerFillSummary {
  containerKey: string;
  quantity: number;
  weightUsedLb: number;
  weightCapacityLb: number | null;
  weightOverflow: boolean;
  volumeUsedCuFt: number;
  volumeCapacityCuFt: number | null;
  volumeOverflow: boolean;
  slotFills: ContainerSlotFill[];
  countOnly: boolean;
}

const LB_PER_CU_FT = 30;
const MAP_CASE_MAX_UNITS = 10;
const PARCHMENT_UNIT_COST = 2;

export function containerSpec(catalogKey: string): ContainerSpec | null {
  const resolved = resolveEquipmentPick(catalogKey);
  if (!resolved || resolved.kind === "homebrew") return null;
  return resolved.item.container ?? null;
}

export function isContainerCatalogKey(catalogKey: string): boolean {
  return containerSpec(catalogKey) != null;
}

export function ownedContainers(character: Character): OwnedContainer[] {
  const containers: OwnedContainer[] = [];
  for (const entry of character.adventuringGear) {
    if (entry.quantity <= 0) continue;
    const spec = containerSpec(entry.key);
    if (!spec) continue;
    containers.push({ key: entry.key, quantity: entry.quantity, spec });
  }
  return containers;
}

export function containerQuantity(character: Character, containerKey: string): number {
  return character.adventuringGear.find((entry) => entry.key === containerKey)?.quantity ?? 0;
}

export function containerContentsWeightless(spec: ContainerSpec): boolean {
  return spec.contentsWeightless === true;
}

export function itemWeightlessForCarrying(_character: Character, containerKey: string | undefined): boolean {
  if (!containerKey) return false;
  const spec = containerSpec(containerKey);
  return spec ? containerContentsWeightless(spec) : false;
}

export function parseStorableItemRef(ref: string): StorableItemRef | null {
  const match = /^(gear|weapon|armor|misc|magicAmmo):(.+)$/.exec(ref);
  if (!match) return null;
  return `${match[1]}:${match[2]}` as StorableItemRef;
}

export function storableItemRefKind(ref: StorableItemRef): StorableItemRef extends `${infer K}:${string}` ? K : never {
  return ref.split(":")[0] as StorableItemRef extends `${infer K}:${string}` ? K : never;
}

function gearEntryForKey(character: Character, key: string): AdventuringGearEntry | undefined {
  return character.adventuringGear.find((entry) => entry.key === key);
}

function weaponForId(character: Character, id: string): CharacterWeapon | undefined {
  return character.weapons.find((entry) => entry.id === id);
}

function armorForId(character: Character, id: string): CharacterArmor | undefined {
  return character.armor.find((entry) => entry.id === id);
}

function miscForId(character: Character, id: string): InventoryItem | undefined {
  return character.inventoryItems.find((entry) => entry.id === id);
}

function magicAmmoForId(character: Character, id: string): MagicAmmunitionStack | undefined {
  return character.magicAmmunition.find((entry) => entry.id === id);
}

export function storedInForRef(character: Character, ref: StorableItemRef): string | undefined {
  const kind = storableItemRefKind(ref);
  if (kind === "gear") {
    const key = ref.slice("gear:".length);
    return gearEntryForKey(character, key)?.storedIn;
  }
  if (kind === "weapon") {
    return weaponForId(character, ref.slice("weapon:".length))?.storedIn;
  }
  if (kind === "armor") {
    return armorForId(character, ref.slice("armor:".length))?.storedIn;
  }
  if (kind === "misc") {
    return miscForId(character, ref.slice("misc:".length))?.storedIn;
  }
  return magicAmmoForId(character, ref.slice("magicAmmo:".length))?.storedIn;
}

function itemVolumeCuFt(weightLb: number, explicit?: number): number {
  if (explicit != null && explicit >= 0) return explicit;
  return weightLb / LB_PER_CU_FT;
}

function gearStoredWeightLb(entry: AdventuringGearEntry): number {
  const resolved = resolveEquipmentPick(entry.key);
  if (!resolved || resolved.kind === "homebrew") return 0;
  return adventuringGearEntryWeightLb(entry, resolved.item.weightLb);
}

function gearStoredVolumeCuFt(entry: AdventuringGearEntry): number {
  const resolved = resolveEquipmentPick(entry.key);
  if (!resolved || resolved.kind === "homebrew") return 0;
  const weight = adventuringGearEntryWeightLb(entry, resolved.item.weightLb);
  const explicit = resolved.kind === "gear" ? resolved.item.volumeCuFt : undefined;
  return itemVolumeCuFt(weight, explicit);
}

function weaponStoredWeightLb(weapon: CharacterWeapon): number {
  const data = findByKey(WEAPONS, weapon.key);
  if (!data) return 0;
  return weaponCarriedWeightLb(weapon, data);
}

function weaponStoredVolumeCuFt(weapon: CharacterWeapon): number {
  return itemVolumeCuFt(weaponStoredWeightLb(weapon));
}

function armorStoredWeightLb(armor: CharacterArmor): number {
  const data = findByKey(ARMOR, armor.key);
  return data?.weightLb ?? 0;
}

function armorStoredVolumeCuFt(armor: CharacterArmor): number {
  return itemVolumeCuFt(armorStoredWeightLb(armor));
}

function ammunitionStoredForContainer(
  entries: readonly AmmunitionStoredEntry[] | undefined,
  containerKey: string,
  ammoType?: AmmoType,
): number {
  return (entries ?? []).reduce((total, entry) => {
    if (entry.containerKey !== containerKey) return total;
    if (ammoType && entry.ammoType !== ammoType) return total;
    return total + entry.count;
  }, 0);
}

function totalAmmunitionStored(
  entries: readonly AmmunitionStoredEntry[] | undefined,
  ammoType: AmmoType,
): number {
  return (entries ?? []).reduce((total, entry) => {
    if (entry.ammoType !== ammoType) return total;
    return total + entry.count;
  }, 0);
}

export function looseAmmunitionCount(character: Character, ammoType: AmmoType): number {
  const total = ammunitionRemaining(character.ammunitionRemaining, ammoType);
  return Math.max(0, total - totalAmmunitionStored(character.ammunitionStored, ammoType));
}

function ammoPieceWeightLb(ammoType: AmmoType, count: number): number {
  const stats = AMMUNITION_STATS[ammoType];
  return count * (stats.packWeightLb / stats.packSize);
}

function mapCaseSheetUnits(character: Character, containerKey: string): number {
  let units = 0;
  for (const entry of character.adventuringGear) {
    if (entry.storedIn !== containerKey) continue;
    if (entry.key === "paper") units += entry.quantity;
    if (entry.key === "parchment") units += entry.quantity * PARCHMENT_UNIT_COST;
  }
  return units;
}

function acceptRuleMatchesGear(rule: ContainerAcceptRule, gearKey: string): boolean {
  return rule.gearKeys?.includes(gearKey) ?? false;
}

function acceptRuleMatchesAmmo(rule: ContainerAcceptRule, ammoType: AmmoType): boolean {
  return rule.ammoTypes?.includes(ammoType) ?? false;
}

function acceptRuleMatchesWeapon(rule: ContainerAcceptRule, weaponKey: string): boolean {
  return rule.weaponKeys?.includes(weaponKey) ?? false;
}

function scaledMax(ruleMax: number, containerQuantity: number): number {
  return ruleMax * Math.max(1, containerQuantity);
}

function countAmmoRuleUsed(character: Character, containerKey: string, rule: ContainerAcceptRule): number {
  return (rule.ammoTypes ?? []).reduce((total, ammoType) => {
    return total + ammunitionStoredForContainer(character.ammunitionStored, containerKey, ammoType as AmmoType);
  }, 0);
}

function countGearRuleUsed(character: Character, containerKey: string, rule: ContainerAcceptRule): number {
  return character.adventuringGear.reduce((total, entry) => {
    if (entry.storedIn !== containerKey || !rule.gearKeys?.includes(entry.key)) return total;
    return total + entry.quantity;
  }, 0);
}

function countWeaponRuleUsed(
  character: Character,
  containerKey: string,
  rule: ContainerAcceptRule,
  ignoreRef?: StorableItemRef,
): number {
  return character.weapons.reduce((total, weapon) => {
    if (weapon.storedIn !== containerKey || !rule.weaponKeys?.includes(weapon.key)) return total;
    const ref = `weapon:${weapon.id}` as StorableItemRef;
    if (ignoreRef === ref) return total;
    return total + weaponQuantity(weapon);
  }, 0);
}

function countUsedForAcceptRule(
  character: Character,
  containerKey: string,
  rule: ContainerAcceptRule,
  _ruleIndex: number,
  spec: ContainerSpec,
  _containerQty: number,
  ignoreRef?: StorableItemRef,
): number {
  if (containerKey === MAP_OR_SCROLL_CASE_KEY && spec.accept && rule.gearKeys) {
    return mapCaseSheetUnits(character, containerKey);
  }
  if (rule.ammoTypes) return countAmmoRuleUsed(character, containerKey, rule);
  if (rule.gearKeys) return countGearRuleUsed(character, containerKey, rule);
  if (rule.weaponKeys) return countWeaponRuleUsed(character, containerKey, rule, ignoreRef);
  return 0;
}

function findAcceptRuleIndex(
  spec: ContainerSpec,
  gearKey?: string,
  ammoType?: AmmoType,
  weaponKey?: string,
): number {
  if (!spec.accept) return -1;
  return spec.accept.findIndex((rule) => {
    if (gearKey && acceptRuleMatchesGear(rule, gearKey)) return true;
    if (ammoType && acceptRuleMatchesAmmo(rule, ammoType)) return true;
    if (weaponKey && acceptRuleMatchesWeapon(rule, weaponKey)) return true;
    return false;
  });
}

function appendStoredMass(
  totals: { weightUsedLb: number; volumeUsedCuFt: number },
  weightLb: number,
  countOnly: boolean,
  volumeCuFt?: number,
): void {
  totals.weightUsedLb += weightLb;
  if (!countOnly) totals.volumeUsedCuFt += volumeCuFt ?? itemVolumeCuFt(weightLb);
}

function gearFillInContainer(
  character: Character,
  containerKey: string,
  countOnly: boolean,
  totals: { weightUsedLb: number; volumeUsedCuFt: number },
): void {
  for (const entry of character.adventuringGear) {
    if (entry.storedIn !== containerKey) continue;
    appendStoredMass(totals, gearStoredWeightLb(entry), countOnly, gearStoredVolumeCuFt(entry));
  }
}

function armoryFillInContainer(
  character: Character,
  containerKey: string,
  countOnly: boolean,
  totals: { weightUsedLb: number; volumeUsedCuFt: number },
): void {
  for (const weapon of character.weapons) {
    if (weapon.storedIn !== containerKey) continue;
    appendStoredMass(totals, weaponStoredWeightLb(weapon), countOnly, weaponStoredVolumeCuFt(weapon));
  }
  for (const armor of character.armor) {
    if (armor.storedIn !== containerKey) continue;
    appendStoredMass(totals, armorStoredWeightLb(armor), countOnly, armorStoredVolumeCuFt(armor));
  }
}

function miscFillInContainer(
  character: Character,
  containerKey: string,
  countOnly: boolean,
  totals: { weightUsedLb: number; volumeUsedCuFt: number },
): void {
  for (const item of character.inventoryItems) {
    if (item.storedIn !== containerKey) continue;
    appendStoredMass(totals, item.weightLb, countOnly);
  }
  for (const stack of character.magicAmmunition) {
    if (stack.storedIn !== containerKey) continue;
    const remaining = magicAmmoStackRemaining(character.magicAmmunition, stack.id);
    appendStoredMass(totals, ammoPieceWeightLb(stack.ammoType, remaining), countOnly);
  }
  for (const stored of character.ammunitionStored ?? []) {
    if (stored.containerKey !== containerKey) continue;
    appendStoredMass(totals, ammoPieceWeightLb(stored.ammoType, stored.count), countOnly);
  }
}

function storedFillInContainer(
  character: Character,
  containerKey: string,
  countOnly: boolean,
): { weightUsedLb: number; volumeUsedCuFt: number } {
  const totals = { weightUsedLb: 0, volumeUsedCuFt: 0 };
  gearFillInContainer(character, containerKey, countOnly, totals);
  armoryFillInContainer(character, containerKey, countOnly, totals);
  miscFillInContainer(character, containerKey, countOnly, totals);
  return totals;
}

export function containerFillSummary(character: Character, containerKey: string): ContainerFillSummary | null {
  const owned = ownedContainers(character).find((entry) => entry.key === containerKey);
  if (!owned) return null;
  const { spec, quantity } = owned;
  const countOnly = Boolean(spec.accept?.length) && spec.weightCapacityLb == null && spec.volumeCapacityCuFt == null;

  const { weightUsedLb, volumeUsedCuFt } = storedFillInContainer(character, containerKey, countOnly);

  const weightCapacityLb =
    spec.weightCapacityLb != null ? spec.weightCapacityLb * quantity : null;
  const volumeCapacityCuFt =
    spec.volumeCapacityCuFt != null ? spec.volumeCapacityCuFt * quantity : null;

  const slotFills: ContainerSlotFill[] = (spec.accept ?? []).map((rule, ruleIndex) => {
    const max = scaledMax(rule.max, quantity);
    const used = countUsedForAcceptRule(character, containerKey, rule, ruleIndex, spec, quantity);
    return { ruleIndex, used, max, hardFull: used >= max };
  });

  return {
    containerKey,
    quantity,
    weightUsedLb,
    weightCapacityLb,
    weightOverflow: weightCapacityLb != null && weightUsedLb > weightCapacityLb,
    volumeUsedCuFt,
    volumeCapacityCuFt,
    volumeOverflow: volumeCapacityCuFt != null && volumeUsedCuFt > volumeCapacityCuFt,
    slotFills,
    countOnly,
  };
}

interface StowSlotTarget {
  gearKey?: string;
  ammoType?: AmmoType;
  weaponKey?: string;
  addCount: number;
}

function stowSlotTargetForRef(character: Character, ref: StorableItemRef): StowSlotTarget | null {
  const kind = storableItemRefKind(ref);
  if (kind === "gear") {
    const gearKey = ref.slice("gear:".length);
    return { gearKey, addCount: gearEntryForKey(character, gearKey)?.quantity ?? 1 };
  }
  if (kind === "weapon") {
    const weapon = weaponForId(character, ref.slice("weapon:".length));
    if (!weapon) return null;
    return { weaponKey: weapon.key, addCount: weaponQuantity(weapon) };
  }
  if (kind === "armor") return null;
  if (kind === "magicAmmo") {
    const stack = magicAmmoForId(character, ref.slice("magicAmmo:".length));
    if (!stack) return null;
    return { ammoType: stack.ammoType, addCount: magicAmmoStackRemaining(character.magicAmmunition, stack.id) };
  }
  return null;
}

function wouldExceedAcceptHardCap(
  character: Character,
  _containerKey: string,
  _spec: ContainerSpec,
  _containerQty: number,
  ref: StorableItemRef,
  nextContainerKey: string | null,
): boolean {
  if (!nextContainerKey) return false;
  const ownedQty = containerQuantity(character, nextContainerKey);
  if (ownedQty <= 0) return true;
  const targetSpec = containerSpec(nextContainerKey);
  if (!targetSpec?.accept?.length) return false;
  const accept = targetSpec.accept;

  const target = stowSlotTargetForRef(character, ref);
  if (!target) return true;
  if (target.gearKey === nextContainerKey) return true;

  const ruleIndex = findAcceptRuleIndex(targetSpec, target.gearKey, target.ammoType, target.weaponKey);
  if (ruleIndex < 0) return true;

  const rule = accept[ruleIndex];
  const used = countUsedForAcceptRule(character, nextContainerKey, rule, ruleIndex, targetSpec, ownedQty, ref);

  if (nextContainerKey === MAP_OR_SCROLL_CASE_KEY && rule.gearKeys && target.gearKey) {
    const addUnits = target.gearKey === "parchment" ? target.addCount * PARCHMENT_UNIT_COST : target.addCount;
    return used + addUnits > MAP_CASE_MAX_UNITS * ownedQty;
  }

  const max = scaledMax(rule.max, ownedQty);
  const currentInTarget = storedInForRef(character, ref) === nextContainerKey;
  const adjustedUsed = currentInTarget ? used - target.addCount : used;
  return adjustedUsed + target.addCount > max;
}

function isNestedContainerStore(_containerKey: string, ref: StorableItemRef): boolean {
  const kind = storableItemRefKind(ref);
  if (kind === "gear") {
    const gearKey = ref.slice("gear:".length);
    return isContainerCatalogKey(gearKey);
  }
  return false;
}

function refBlockedFromContainer(ref: StorableItemRef, containerKey: string): boolean {
  if (isNestedContainerStore(containerKey, ref)) return true;
  const kind = storableItemRefKind(ref);
  if (kind !== "gear") return false;
  const gearKey = ref.slice("gear:".length);
  return gearKey === containerKey || isContainerCatalogKey(gearKey);
}

export function canStoreInContainer(
  character: Character,
  ref: StorableItemRef,
  containerKey: string | null,
): boolean {
  if (containerKey === null) return true;
  if (containerQuantity(character, containerKey) <= 0) return false;
  const targetSpec = containerSpec(containerKey);
  if (!targetSpec) return false;
  if (refBlockedFromContainer(ref, containerKey)) return false;

  const qty = containerQuantity(character, containerKey);
  if (targetSpec.accept?.length) {
    const target = stowSlotTargetForRef(character, ref);
    if (!target) return false;
    if (findAcceptRuleIndex(targetSpec, target.gearKey, target.ammoType, target.weaponKey) < 0) return false;
  }

  return !wouldExceedAcceptHardCap(character, containerKey, targetSpec, qty, ref, containerKey);
}

export function listStorableItemRefs(character: Character): StorableItemRef[] {
  const refs: StorableItemRef[] = [];
  for (const entry of character.adventuringGear) {
    if (isContainerCatalogKey(entry.key)) continue;
    refs.push(`gear:${entry.key}`);
  }
  for (const weapon of character.weapons) {
    refs.push(`weapon:${weapon.id}`);
  }
  for (const armor of character.armor) {
    refs.push(`armor:${armor.id}`);
  }
  for (const item of character.inventoryItems) {
    refs.push(`misc:${item.id}`);
  }
  for (const stack of character.magicAmmunition) {
    if (magicAmmoStackRemaining(character.magicAmmunition, stack.id) > 0) {
      refs.push(`magicAmmo:${stack.id}`);
    }
  }
  return refs;
}

export function eligibleStorableRefsForContainer(character: Character, containerKey: string): StorableItemRef[] {
  return listStorableItemRefs(character).filter(
    (ref) => canStoreInContainer(character, ref, containerKey) && storedInForRef(character, ref) !== containerKey,
  );
}

export function contentsRefsInContainer(character: Character, containerKey: string): StorableItemRef[] {
  return listStorableItemRefs(character).filter((ref) => storedInForRef(character, ref) === containerKey);
}

export function clampAmmunitionStored(
  ammunitionRemainingMap: Partial<Record<AmmoType, number>>,
  stored: AmmunitionStoredEntry[] | undefined,
): AmmunitionStoredEntry[] {
  const entries = [...(stored ?? [])];
  const next: AmmunitionStoredEntry[] = [];
  const totals: Partial<Record<AmmoType, number>> = {};

  for (const entry of entries) {
    if (entry.count <= 0) continue;
    const typeTotal = ammunitionRemaining(ammunitionRemainingMap, entry.ammoType);
    const used = (totals[entry.ammoType] ?? 0) + entry.count;
    if (used > typeTotal) {
      const allowed = Math.max(0, typeTotal - (totals[entry.ammoType] ?? 0));
      if (allowed > 0) next.push({ ...entry, count: allowed });
      totals[entry.ammoType] = (totals[entry.ammoType] ?? 0) + allowed;
    } else {
      next.push(entry);
      totals[entry.ammoType] = used;
    }
  }
  return next;
}

export function purgeStoredInForContainer(character: Character, containerKey: string): Character {
  return sanitizeContainerState({
    ...character,
    adventuringGear: character.adventuringGear.map((entry) =>
      entry.storedIn === containerKey ? { ...entry, storedIn: undefined } : entry,
    ),
    weapons: character.weapons.map((weapon) =>
      weapon.storedIn === containerKey ? { ...weapon, storedIn: undefined } : weapon,
    ),
    armor: character.armor.map((armor) => (armor.storedIn === containerKey ? { ...armor, storedIn: undefined } : armor)),
    inventoryItems: character.inventoryItems.map((item) =>
      item.storedIn === containerKey ? { ...item, storedIn: undefined } : item,
    ),
    magicAmmunition: character.magicAmmunition.map((stack) =>
      stack.storedIn === containerKey ? { ...stack, storedIn: undefined } : stack,
    ),
    ammunitionStored: (character.ammunitionStored ?? []).filter((entry) => entry.containerKey !== containerKey),
  });
}

export function sanitizeContainerState(character: Character): Character {
  const validContainerKeys = new Set(ownedContainers(character).map((entry) => entry.key));
  const cleanStoredIn = (key: string | undefined): string | undefined =>
    key && validContainerKeys.has(key) ? key : undefined;

  let next: Character = {
    ...character,
    adventuringGear: character.adventuringGear.map((entry) => ({
      ...entry,
      storedIn: cleanStoredIn(entry.storedIn),
    })),
    weapons: character.weapons.map((weapon) => ({
      ...weapon,
      storedIn: cleanStoredIn(weapon.storedIn),
    })),
    armor: character.armor.map((armor) => ({
      ...armor,
      storedIn: cleanStoredIn(armor.storedIn),
    })),
    inventoryItems: character.inventoryItems.map((item) => ({
      ...item,
      storedIn: cleanStoredIn(item.storedIn),
    })),
    magicAmmunition: character.magicAmmunition.map((stack) => ({
      ...stack,
      storedIn: cleanStoredIn(stack.storedIn),
    })),
    ammunitionStored: clampAmmunitionStored(
      character.ammunitionRemaining,
      (character.ammunitionStored ?? []).filter((entry) => validContainerKeys.has(entry.containerKey)),
    ),
  };

  for (const entry of next.adventuringGear) {
    if (entry.storedIn && entry.storedIn === entry.key) {
      next = purgeStoredInForContainer(next, entry.key);
    }
  }

  return next;
}

export function applyItemStoredIn(
  character: Character,
  ref: StorableItemRef,
  containerKey: string | null,
): Character | null {
  if (!canStoreInContainer(character, ref, containerKey)) return null;

  const kind = storableItemRefKind(ref);
  if (kind === "gear") {
    const key = ref.slice("gear:".length);
    if (!gearEntryForKey(character, key)) return null;
    return sanitizeContainerState({
      ...character,
      adventuringGear: character.adventuringGear.map((entry) =>
        entry.key === key ? { ...entry, storedIn: containerKey ?? undefined } : entry,
      ),
    });
  }
  if (kind === "weapon") {
    const id = ref.slice("weapon:".length);
    if (!weaponForId(character, id)) return null;
    return sanitizeContainerState({
      ...character,
      weapons: character.weapons.map((weapon) =>
        weapon.id === id ? { ...weapon, storedIn: containerKey ?? undefined } : weapon,
      ),
    });
  }
  if (kind === "armor") {
    const id = ref.slice("armor:".length);
    if (!armorForId(character, id)) return null;
    return sanitizeContainerState({
      ...character,
      armor: character.armor.map((armor) =>
        armor.id === id
          ? { ...armor, storedIn: containerKey ?? undefined, worn: containerKey ? false : armor.worn }
          : armor,
      ),
    });
  }
  if (kind === "misc") {
    const id = ref.slice("misc:".length);
    if (!miscForId(character, id)) return null;
    return sanitizeContainerState({
      ...character,
      inventoryItems: character.inventoryItems.map((item) =>
        item.id === id ? { ...item, storedIn: containerKey ?? undefined } : item,
      ),
    });
  }
  const id = ref.slice("magicAmmo:".length);
  if (!magicAmmoForId(character, id)) return null;
  return sanitizeContainerState({
    ...character,
    magicAmmunition: character.magicAmmunition.map((stack) =>
      stack.id === id ? { ...stack, storedIn: containerKey ?? undefined } : stack,
    ),
  });
}

export function applyAmmunitionStored(
  character: Character,
  ammoType: AmmoType,
  containerKey: string,
  count: number,
): Character | null {
  if (containerQuantity(character, containerKey) <= 0) return null;
  const spec = containerSpec(containerKey);
  if (!spec?.accept?.some((rule) => acceptRuleMatchesAmmo(rule, ammoType))) return null;

  const total = ammunitionRemaining(character.ammunitionRemaining, ammoType);
  const nextCount = Math.max(0, Math.floor(count));
  const without = (character.ammunitionStored ?? []).filter(
    (entry) => !(entry.ammoType === ammoType && entry.containerKey === containerKey),
  );
  const otherStored = totalAmmunitionStored(without, ammoType);
  if (nextCount + otherStored > total) return null;

  if (nextCount > 0) {
    const ruleIndex = findAcceptRuleIndex(spec, undefined, ammoType);
    if (ruleIndex < 0) return null;
    const rule = spec.accept[ruleIndex];
    const qty = containerQuantity(character, containerKey);
    const used = countUsedForAcceptRule(character, containerKey, rule, ruleIndex, spec, qty);
    const current = ammunitionStoredForContainer(character.ammunitionStored, containerKey, ammoType);
    if (used - current + nextCount > scaledMax(rule.max, qty)) return null;
  }

  const ammunitionStored =
    nextCount > 0
      ? [...without, { ammoType, containerKey, count: nextCount }]
      : without;

  return sanitizeContainerState({ ...character, ammunitionStored });
}

export function weightlessStoredAmmunitionLb(character: Character): number {
  let omitted = 0;
  for (const stored of character.ammunitionStored ?? []) {
    if (!itemWeightlessForCarrying(character, stored.containerKey)) continue;
    omitted += ammoPieceWeightLb(stored.ammoType, stored.count);
  }
  return omitted;
}

export function weightlessStoredMagicAmmunitionLb(character: Character): number {
  let omitted = 0;
  for (const stack of character.magicAmmunition) {
    if (!itemWeightlessForCarrying(character, stack.storedIn)) continue;
    const remaining = magicAmmoStackRemaining(character.magicAmmunition, stack.id);
    omitted += ammoPieceWeightLb(stack.ammoType, remaining);
  }
  return omitted;
}