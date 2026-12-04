import { CLASSES, SUBCLASSES, findByKey } from "../../data";
import type { AbilityId, ClassData, SpellListMode } from "../../data/types";
import type { ResolvedClassLevel } from "../../domain/classLevels";
import { hasSpellcastingFeature } from "../../domain/multiclassCasterLevel";
import {
  effectiveSpellListClassKey,
  grantSpellcastingEffect,
  type PerClassSpellcasting,
} from "../../domain/spellcasting";
import {
  allCharacterSpellbookKeys,
  allPerClassSpellPicks,
  allSpellbookKeys,
  buildCharacterSpellEntries,
  cantripPicksForClass,
  classSpellListFor,
  filterOwnedSpellPickOptions,
  findSpellByKey,
  preparedSpellPickOptions,
  spellbookListKeys,
  spellPickLimitsByClass,
  subclassKeyForClass,
  subclassSpellbookPickOptions,
  type CharacterSpellEntry,
  type ClassFeatureSpellPickRef,
  type GrantedSpellEntry,
  type SpellPickLimits,
} from "../../domain/spellSelection";
import { findSubclass, subclassSpellbookPickCount, subclassSpellbookPickGrants } from "../../domain/subclasses";
import type { Character, CharacterAction } from "../../state/characterState";
import { classSpellPickSectionHasContent } from "./classSpellPickSectionContent";

type SubclassData = ReturnType<typeof findSubclass>;

const classDataFor = (classKey: string) => findByKey(CLASSES, classKey) ?? null;
const subclassDataFor = (subclassKey: string) => findByKey(SUBCLASSES, subclassKey) ?? null;

/** Spell pick limits for each class of a multiclass character. */
export function pickLimitsByClass(
  classLevels: ResolvedClassLevel[],
  abilityModifiers: Record<AbilityId, number>,
  character: Pick<Character, "subclassByClass" | "classFeatureChoicesByClass">,
): Record<string, SpellPickLimits> {
  return spellPickLimitsByClass(classLevels, {
    abilityModifiers,
    getClassData: classDataFor,
    subclassByClass: character.subclassByClass,
    classFeatureChoicesByClass: character.classFeatureChoicesByClass,
    getSubclassData: subclassDataFor,
  });
}

/** Granted spells for every class level, keeping the first entry for each spell key. */
export function mergeGrantedSpellsByClass(
  classLevels: ResolvedClassLevel[],
  grantedForClass: (classLevel: ResolvedClassLevel) => GrantedSpellEntry[],
): GrantedSpellEntry[] {
  const seen = new Set<string>();
  const merged: GrantedSpellEntry[] = [];
  for (const classLevel of classLevels) {
    for (const entry of grantedForClass(classLevel)) {
      if (seen.has(entry.spellKey)) continue;
      seen.add(entry.spellKey);
      merged.push(entry);
    }
  }
  return merged;
}

function usesWizardSpellbook(
  isMulticlass: boolean,
  classLevels: ResolvedClassLevel[],
  classData: ClassData | null | undefined,
): boolean {
  if (!isMulticlass) return classData?.spellProgression?.listMode === "spellbook";
  return classLevels.some(({ classKey }) => classDataFor(classKey)?.spellProgression?.listMode === "spellbook");
}

/** Every spell the character has, for the spell description list. */
export function characterSpellListEntries(input: {
  character: Character;
  classLevels: ResolvedClassLevel[];
  grantedSpells: GrantedSpellEntry[];
  hasRitualCaster: boolean;
  isMulticlass: boolean;
  classData: ClassData | null | undefined;
  unionCantrips: string[];
}): CharacterSpellEntry[] {
  const { character, classLevels, isMulticlass } = input;
  const granted = input.hasRitualCaster
    ? input.grantedSpells.filter((entry) => entry.featKey !== "ritual-caster")
    : input.grantedSpells;
  const spellPicks = isMulticlass ? allPerClassSpellPicks(character, classLevels) : character.spellPicks;
  return buildCharacterSpellEntries({
    cantripPicks: input.unionCantrips,
    spellPicks,
    granted,
    alwaysPreparedPicks: character.alwaysPreparedSpellPicks,
    ...(usesWizardSpellbook(isMulticlass, classLevels, input.classData)
      ? { spellbookKnownKeys: allCharacterSpellbookKeys(character, classLevels) }
      : {}),
  });
}

/** Spell entries bucketed by spell level, lowest level first. */
export function groupSpellEntriesByLevel(entries: CharacterSpellEntry[]): [number, CharacterSpellEntry[]][] {
  const buckets = new Map<number, CharacterSpellEntry[]>();
  for (const entry of entries) {
    const level = findSpellByKey(entry.spellKey)?.level ?? 0;
    const list = buckets.get(level);
    if (list) {
      list.push(entry);
    } else {
      buckets.set(level, [entry]);
    }
  }
  return [...buckets.entries()].sort((a, b) => a[0] - b[0]);
}

/** Cantrips the character can still pick from the spell lists of all their classes. */
export function cantripPickOptions(
  character: Character,
  classLevels: ResolvedClassLevel[],
  ownedSpellKeys: Set<string>,
  unionCantrips: string[],
): string[] {
  const keys = new Set<string>();
  for (const { classKey, classLevel } of classLevels) {
    const subclass = findSubclass(classKey, subclassKeyForClass(character, classKey));
    const listClassKey = effectiveSpellListClassKey(classDataFor(classKey), subclass, classLevel);
    for (const key of classSpellListFor(classKey, listClassKey).cantrips) {
      keys.add(key);
    }
  }
  return filterOwnedSpellPickOptions([...keys], ownedSpellKeys, unionCantrips);
}

/** Names of the classes that share the Spellcasting slot pool, comma-separated. */
export function spellSlotPoolClassNames(
  classLevels: ResolvedClassLevel[],
  subclassByClass: Character["subclassByClass"],
  className: (classKey: string, classData: ClassData | null) => string,
): string {
  const casterCtx = { subclassByClass, getClassData: classDataFor, getSubclassData: subclassDataFor };
  return classLevels
    .filter(({ classKey, classLevel }) => hasSpellcastingFeature(classKey, classLevel, casterCtx))
    .map(({ classKey }) => className(classKey, classDataFor(classKey)))
    .join(", ");
}

/** Whether any class of a multiclass character has a spell pick section to show. */
export function multiclassHasSpellPickContent(
  character: Character,
  castingClasses: PerClassSpellcasting[],
  limitsByClass: Record<string, SpellPickLimits>,
): boolean {
  return castingClasses.some(({ classKey, classLevel, summary }) => {
    const limits = limitsByClass[classKey];
    if (!summary || !limits) return false;
    const subclassData = findSubclass(classKey, subclassKeyForClass(character, classKey));
    const listMode = limits.listMode ?? classDataFor(classKey)?.spellProgression?.listMode ?? null;
    const hasSubclassSpellcasting = grantSpellcastingEffect(subclassData, classLevel) != null;
    return classSpellPickSectionHasContent(limits, summary, listMode, hasSubclassSpellcasting);
  });
}

export interface SingleClassSpellbookOptions {
  /** Spells the wizard can still copy into their spellbook. */
  spellbookOptions: string[];
  /** Every spell already in the spellbook. */
  spellbookKnownKeys: string[];
  subclassSpellbookMax: number;
  subclassSpellbookSchool: string | undefined;
  subclassSpellbookAllowed: string[];
  /** Spells the character can still prepare or learn. */
  preparedOptions: string[];
}

/** Pick options for a single-class caster's spellbook and prepared/known spells. */
export function singleClassSpellbookOptions(input: {
  character: Character;
  classData: ClassData | null | undefined;
  subclassData: SubclassData;
  primarySubclassKey: string | null;
  isWizard: boolean;
  ownedSpellKeys: Set<string>;
}): SingleClassSpellbookOptions {
  const { character, subclassData, isWizard, ownedSpellKeys } = input;
  const spellbookKnownKeys = allSpellbookKeys({
    spellbookPicks: character.spellbookPicks,
    spellbookExtraPicks: character.spellbookExtraPicks,
    subclassSpellbookPicks: character.subclassSpellbookPicks,
  });
  const subclassSpellbookGrants = subclassSpellbookPickGrants(subclassData, character.level);
  const preparedOptions = isWizard
    ? spellbookKnownKeys
    : preparedSpellPickOptions(character.classKey, character.level, input.primarySubclassKey);
  return {
    spellbookOptions: filterOwnedSpellPickOptions(
      spellbookListKeys(input.classData ?? null, character.level, subclassData),
      ownedSpellKeys,
      spellbookKnownKeys,
    ),
    spellbookKnownKeys,
    subclassSpellbookMax: subclassSpellbookPickCount(subclassData, character.level),
    subclassSpellbookSchool: subclassSpellbookGrants[0]?.school,
    subclassSpellbookAllowed: subclassSpellbookGrants.flatMap((grant) =>
      subclassSpellbookPickOptions(character.classKey, grant.school, grant.maxSpellLevel, character.level),
    ),
    preparedOptions: filterOwnedSpellPickOptions(
      preparedOptions,
      ownedSpellKeys,
      isWizard ? [...character.spellPicks, ...spellbookKnownKeys] : character.spellPicks,
    ),
  };
}

/** Effective list mode of the single-class caster's spell picks. */
export function singleClassListMode(
  limits: SpellPickLimits,
  classData: ClassData | null | undefined,
): SpellListMode | null {
  return limits.listMode ?? classData?.spellProgression?.listMode ?? null;
}

function classFeatureSpellPickRemoval(
  character: Character,
  pick: ClassFeatureSpellPickRef,
  spellKey: string,
): CharacterAction | null {
  const picks = character.classFeatureSpellPicks[pick.featureKey];
  if (!picks) return null;
  const pool = pick.kind === "cantrip" ? picks.cantrips : picks.rituals;
  const index = pool.findIndex((entry) => entry === spellKey);
  if (index < 0) return null;
  return { type: "SET_CLASS_FEATURE_SPELL_PICK", featureKey: pick.featureKey, kind: pick.kind, index, spellKey: null };
}

function multiclassCantripRemoval(
  character: Character,
  classLevels: ResolvedClassLevel[],
  spellKey: string,
): CharacterAction | null {
  const owner = classLevels.find(({ classKey }) => cantripPicksForClass(character, classKey).includes(spellKey));
  return owner ? { type: "REMOVE_CLASS_CANTRIP_PICK", classKey: owner.classKey, spellKey } : null;
}

function multiclassSpellRemoval(
  character: Character,
  classLevels: ResolvedClassLevel[],
  spellKey: string,
): CharacterAction | null {
  const owner = classLevels.find(({ classKey }) => character.spellPicksByClass[classKey]?.includes(spellKey));
  if (owner) return { type: "REMOVE_CLASS_SPELL_PICK", classKey: owner.classKey, spellKey };
  return character.spellPicks.includes(spellKey) ? { type: "REMOVE_SPELL_PICK", spellKey } : null;
}

/** The action that removes a cantrip or spell pick, or null when no class owns it. */
export function removeSpellPickAction(
  character: Character,
  classLevels: ResolvedClassLevel[],
  isMulticlass: boolean,
  pickKind: "cantrip" | "spell",
  spellKey: string,
): CharacterAction | null {
  if (pickKind === "cantrip") {
    return isMulticlass
      ? multiclassCantripRemoval(character, classLevels, spellKey)
      : { type: "REMOVE_CANTRIP_PICK", spellKey };
  }
  return isMulticlass
    ? multiclassSpellRemoval(character, classLevels, spellKey)
    : { type: "REMOVE_SPELL_PICK", spellKey };
}

/** The action that removes a spell from the description list, or null when it cannot be removed. */
export function removeSpellEntryAction(
  character: Character,
  classLevels: ResolvedClassLevel[],
  isMulticlass: boolean,
  entry: CharacterSpellEntry,
): CharacterAction | null {
  if (entry.source === "alwaysPrepared") {
    return { type: "REMOVE_ALWAYS_PREPARED_SPELL_PICK", spellKey: entry.spellKey };
  }
  if (entry.classFeatureSpellPick) {
    return classFeatureSpellPickRemoval(character, entry.classFeatureSpellPick, entry.spellKey);
  }
  if (!entry.pickKind) return null;
  return removeSpellPickAction(character, classLevels, isMulticlass, entry.pickKind, entry.spellKey);
}
