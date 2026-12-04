import { CLASSES, findByKey } from "../data";
import type { ClassFeatureData, RestRecovery, SpeciesFeatureData } from "../data/types";
import type { Character } from "../state/characterState";
import { effectiveLevelPath, resolvedClassLevels } from "./classLevels";
import { featKeysRecoveringOnShortRest } from "./featEffects";
import { pactMagicPool } from "./spellProgression";
import { buildClassFeatureUseTrackers } from "./classFeatures";
import { computeDerivedStats } from "./deriveCharacter";
import { findSubclass, initialSubclassFeatureOptionPicks, subclassFeatureOptionPickCount } from "./subclasses";
import { buildSpeciesFeatureUseTrackers } from "./speciesFeatures";
import { activeSpeciesCantripChoiceKeys } from "./speciesFeatures/contributions";
import { restoreEquipmentRestUsesOnShortRest } from "./equipmentRestUses";
import { reduceExhaustionAfterLongRest } from "./conditions";
import { clearDeathSaves, hasDeathSaveMarks } from "./deathSaves";
import { activeFeatKeysFromSlots, activeFeatSlots } from "./featSlots";
import { applyTrackedCreaturesRest } from "./trackedCreatures";

export type RestKind = "short" | "long";

interface UseTracker {
  featureKey: string;
  maxUses: number;
}

type LimitedUseFeature = Pick<ClassFeatureData | SpeciesFeatureData, "key" | "limitedUses" | "restRecovery">;

function effectiveRestRecovery(recovery?: RestRecovery): RestRecovery {
  return recovery ?? "long";
}

function limitedUseRestRecovery(
  feature: LimitedUseFeature,
  activeFeatures: LimitedUseFeature[],
): RestRecovery {
  if (
    feature.key === "bardic-inspiration" &&
    activeFeatures.some((entry) => entry.key === "font-of-inspiration")
  ) {
    return "short";
  }
  return effectiveRestRecovery(feature.restRecovery);
}

/** Returns `uses` unchanged when `value` already matches; `undefined` removes the key (back to full). */
function withUseValue(
  uses: Record<string, number>,
  key: string,
  value: number | undefined,
): Record<string, number> {
  if (value === undefined) {
    if (!(key in uses)) return uses;
    const { [key]: _removed, ...rest } = uses;
    return rest;
  }
  return uses[key] === value ? uses : { ...uses, [key]: value };
}

function shortRestUseValue(
  uses: Record<string, number>,
  tracker: UseTracker,
  recovery: RestRecovery,
): number | undefined {
  if (recovery === "short") return undefined;
  const newRemaining = Math.min(tracker.maxUses, (uses[tracker.featureKey] ?? tracker.maxUses) + 1);
  return newRemaining === tracker.maxUses ? undefined : newRemaining;
}

function restoreUsesOnShortRest(
  uses: Record<string, number>,
  trackers: UseTracker[],
  features: LimitedUseFeature[],
): Record<string, number> {
  const featureByKey = new Map(features.map((feature) => [feature.key, feature]));
  let next = uses;
  for (const tracker of trackers) {
    const feature = featureByKey.get(tracker.featureKey);
    if (!feature?.limitedUses) continue;
    const recovery = limitedUseRestRecovery(feature, features);
    if (recovery === "long") continue;
    next = withUseValue(next, tracker.featureKey, shortRestUseValue(next, tracker, recovery));
  }
  return next;
}

function resetExperimentalElixirPicks(character: Character): Partial<Character> | null {
  if (character.classKey !== "artificer" || character.subclassKey !== "alchemist") return null;
  const subclass = findSubclass(character.classKey, character.subclassKey);
  if (!subclass) return null;
  const count = subclassFeatureOptionPickCount(subclass, "experimental-elixir", character.level);
  if (count <= 0) return null;
  const current = character.subclassFeatureOptionPicks["experimental-elixir"];
  if (!current?.some((pick) => pick != null)) return null;
  return {
    subclassFeatureOptionPicks: {
      ...character.subclassFeatureOptionPicks,
      "experimental-elixir": initialSubclassFeatureOptionPicks(subclass, character.level)["experimental-elixir"] ?? Array.from({ length: count }, () => null),
    },
  };
}

function activeFeatKeys(character: Character): string[] {
  return activeFeatKeysFromSlots(activeFeatSlots(character));
}

function hasPactMagic(character: Character): boolean {
  const classLevels = resolvedClassLevels(effectiveLevelPath(character));
  const warlock = classLevels.find((entry) => entry.classKey === "warlock");
  if (!warlock) return false;
  const classData = findByKey(CLASSES, "warlock");
  return pactMagicPool(classData, warlock.classLevel) !== null;
}

function restorePactSlotsOnShortRest(character: Character): Partial<Character> | null {
  if (!hasPactMagic(character)) return null;
  if (character.pactSlotRemaining === null) return null;
  return { pactSlotRemaining: null };
}

function restoreFeatUsesOnShortRest(character: Character): Record<string, number> {
  const recoverKeys = featKeysRecoveringOnShortRest(activeFeatKeys(character));
  if (recoverKeys.size === 0 || Object.keys(character.featSpellUses).length === 0) {
    return character.featSpellUses;
  }

  let next = character.featSpellUses;
  let changed = false;
  for (const storageKey of Object.keys(next)) {
    const featKey = storageKey.includes(":") ? storageKey.split(":")[0] : storageKey;
    if (!recoverKeys.has(featKey)) continue;
    if (!changed) {
      next = { ...character.featSpellUses };
      changed = true;
    }
    const { [storageKey]: _removed, ...rest } = next;
    next = rest;
  }
  return changed ? next : character.featSpellUses;
}

/** Long Rest restores all spent Hit Dice to maximum. */
function restoreAllHitDiceOnLongRest(character: Character): Partial<Character> | null {
  const derived = computeDerivedStats(character);
  const depleted = derived.hitDicePools.some((pool) => pool.current < pool.max);
  if (!depleted) return null;

  const updates: Partial<Character> = { hitDiceRemaining: {} };
  if (derived.hitDicePools.length === 1 || character.currentHitDice != null) {
    updates.currentHitDice = null;
  }
  return updates;
}

type RecordField = {
  [K in keyof Character]: Character[K] extends Record<string, unknown> ? K : never;
}[keyof Character];

/** Per-rest counters that a Long Rest clears back to full. */
const LONG_REST_CLEARED_RECORDS = [
  "classFeatureUses",
  "speciesFeatureUses",
  "spellSlotRemaining",
  "createdSpellSlots",
  "featSpellUses",
  "equipmentRestUsesRemaining",
  "classFeaturePoolRemaining",
] as const satisfies readonly RecordField[];

function longRestClearedRecords(character: Character): Partial<Character>[] {
  return LONG_REST_CLEARED_RECORDS.filter((field) => Object.keys(character[field]).length > 0).map(
    (field) => ({ [field]: {} }),
  );
}

function longRestVitalsPatches(character: Character): (Partial<Character> | null)[] {
  const hasTemporaryHitPoints =
    character.temporaryHitPointsMax != null || character.temporaryHitPointsRemaining != null;
  return [
    character.currentHitPoints == null ? null : { currentHitPoints: null },
    character.hitPointMaxBonus > 0 ? { hitPointMaxBonus: 0 } : null,
    character.wildShapeActiveFormKey == null ? null : { wildShapeActiveFormKey: null },
    hasTemporaryHitPoints ? { temporaryHitPointsMax: null, temporaryHitPointsRemaining: null } : null,
    restoreAllHitDiceOnLongRest(character),
    hasDeathSaveMarks(character) ? clearDeathSaves() : null,
    reduceExhaustionAfterLongRest(character),
    character.pactSlotRemaining === null ? null : { pactSlotRemaining: null },
  ];
}

function speciesCantripSwapPatch(character: Character): Partial<Character> | null {
  const derived = computeDerivedStats(character);
  const cantripChoiceKeys = activeSpeciesCantripChoiceKeys(
    derived.speciesData,
    character.speciesLineageKey,
    character.level,
  );
  if (cantripChoiceKeys.length === 0) return null;
  const speciesCantripSwapAvailable = { ...character.speciesCantripSwapAvailable };
  for (const key of cantripChoiceKeys) {
    speciesCantripSwapAvailable[key] = true;
  }
  return { speciesCantripSwapAvailable };
}

function applyLongRest(character: Character): Character {
  const patches = [
    ...longRestClearedRecords(character),
    ...longRestVitalsPatches(character),
    resetExperimentalElixirPicks(character),
    speciesCantripSwapPatch(character),
  ].filter((patch): patch is Partial<Character> => patch != null);
  const rested = patches.reduce<Character>((next, patch) => ({ ...next, ...patch }), character);
  return applyTrackedCreaturesRest(rested, "long");
}

function shortRestFeatureUses(character: Character): Pick<Character, "classFeatureUses" | "speciesFeatureUses"> {
  const derived = computeDerivedStats(character);
  const classTrackers = derived.classData
    ? buildClassFeatureUseTrackers(
        derived.classData,
        character.level,
        derived.abilityModifiers,
        findSubclass(character.classKey, character.subclassKey),
      )
    : [];
  const speciesTrackers = derived.speciesData
    ? buildSpeciesFeatureUseTrackers(
        derived.speciesData,
        character.speciesLineageKey,
        character.level,
        derived.abilityModifiers,
      )
    : [];
  return {
    classFeatureUses: restoreUsesOnShortRest(character.classFeatureUses, classTrackers, derived.activeClassFeatures),
    speciesFeatureUses: restoreUsesOnShortRest(
      character.speciesFeatureUses,
      speciesTrackers,
      derived.activeSpeciesFeatures,
    ),
  };
}

function applyShortRest(character: Character): Character {
  const { classFeatureUses, speciesFeatureUses } = shortRestFeatureUses(character);
  const pactSlotsRestore = restorePactSlotsOnShortRest(character);
  const featSpellUses = restoreFeatUsesOnShortRest(character);
  const equipmentRestUsesRemaining = restoreEquipmentRestUsesOnShortRest(character);

  const unchanged =
    classFeatureUses === character.classFeatureUses &&
    speciesFeatureUses === character.speciesFeatureUses &&
    !pactSlotsRestore &&
    featSpellUses === character.featSpellUses &&
    equipmentRestUsesRemaining === character.equipmentRestUsesRemaining;
  if (unchanged) return applyTrackedCreaturesRest(character, "short");

  return applyTrackedCreaturesRest(
    {
      ...character,
      classFeatureUses,
      speciesFeatureUses,
      featSpellUses,
      equipmentRestUsesRemaining,
      ...(pactSlotsRestore ?? {}),
    },
    "short",
  );
}

export function applyRest(input: Character, kind: RestKind): Character {
  const character =
    input.concentrationSpellKey == null
      ? input
      : { ...input, concentrationSpellKey: null, concentrationRoundsRemaining: null };
  if (kind === "long") return applyLongRest(character);
  if (kind === "short") return applyShortRest(character);
  return character;
}
