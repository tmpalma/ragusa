import { useMemo } from "react";
import { effectiveLevelPath, resolvedClassLevels } from "../../domain/classLevels";
import {
  buildFeatSpellcastingEntries,
  buildFeatSpellUseTrackers,
  isMagicInitiateFeatKey,
} from "../../domain/featEffects";
import { featChoicesResolverForCharacter } from "../../domain/featSlots";
import { grantSpellcastingEffect } from "../../domain/spellcasting";
import {
  activePerClassSpellcasting,
  buildAllGrantedSpells,
  characterConcentrationSpellKeys,
  characterOwnedSpellKeys,
  characterRitualSpellKeys,
  isMulticlassCharacter,
  spellPickLimitsForClass,
  subclassKeyForClass,
  unionCantripPicks,
} from "../../domain/spellSelection";
import { findSubclass } from "../../domain/subclasses";
import { useCharacter } from "../../state/CharacterContext";
import { activeFeatKeysFromCharacter } from "../../state/characterState";
import {
  cantripPickOptions,
  characterSpellListEntries,
  groupSpellEntriesByLevel,
  mergeGrantedSpellsByClass,
  pickLimitsByClass,
  singleClassListMode,
  singleClassSpellbookOptions,
} from "./spellsViewModel";

/** Everything the Spells tab derives from the character, independent of how it is shown. */
export function useSpellCollections() {
  const { character, derived } = useCharacter();
  const { spellcasting, perClassSpellcasting, classData, speciesFeatureContributions } = derived;

  const levelPath = effectiveLevelPath(character);
  const classLevels = useMemo(() => resolvedClassLevels(levelPath), [levelPath]);
  const isMulticlass = isMulticlassCharacter(character);
  const castingClasses = useMemo(() => activePerClassSpellcasting(perClassSpellcasting), [perClassSpellcasting]);
  const activeFeatKeys = useMemo(() => activeFeatKeysFromCharacter(character), [character]);
  const featChoicesFor = useMemo(() => featChoicesResolverForCharacter(character), [character]);
  const { subclassByClass, classFeatureChoicesByClass } = character;
  const limitsByClass = useMemo(
    () => pickLimitsByClass(classLevels, derived.abilityModifiers, { subclassByClass, classFeatureChoicesByClass }),
    [classLevels, derived.abilityModifiers, subclassByClass, classFeatureChoicesByClass],
  );
  const unionCantrips = unionCantripPicks(character);
  const spellSlots = spellcasting?.slotsByLevel;

  const spellKeyInput = useMemo(
    () => ({
      character,
      classLevels,
      speciesCantrips: speciesFeatureContributions.cantrips,
      speciesPreparedSpells: speciesFeatureContributions.preparedSpells,
      activeFeatKeys,
      featChoicesFor,
      spellSlots,
    }),
    [character, classLevels, speciesFeatureContributions, activeFeatKeys, featChoicesFor, spellSlots],
  );
  const grantedSpells = useMemo(
    () =>
      mergeGrantedSpellsByClass(classLevels, ({ classKey, classLevel }) =>
        buildAllGrantedSpells({
          speciesCantrips: spellKeyInput.speciesCantrips,
          speciesPreparedSpells: spellKeyInput.speciesPreparedSpells,
          activeFeatKeys,
          featChoicesFor,
          spellSlots,
          classKey,
          subclassKey: subclassKeyForClass(character, classKey),
          subclassFeatureChoices: character.subclassFeatureChoices,
          classFeatureOptionPicks: character.classFeatureOptionPicks,
          classFeatureSpellPicks: character.classFeatureSpellPicks,
          level: classLevel,
        }),
      ),
    [classLevels, spellKeyInput, character, activeFeatKeys, featChoicesFor, spellSlots],
  );
  const ownedSpellKeys = useMemo(() => characterOwnedSpellKeys(spellKeyInput), [spellKeyInput]);
  const concentrationSpellKeys = useMemo(() => characterConcentrationSpellKeys(spellKeyInput), [spellKeyInput]);
  const ritualSpellKeys = useMemo(() => characterRitualSpellKeys(spellKeyInput), [spellKeyInput]);

  const hasRitualCaster = activeFeatKeys.includes("ritual-caster");
  const characterSpells = useMemo(
    () =>
      characterSpellListEntries({
        character,
        classLevels,
        grantedSpells,
        hasRitualCaster,
        isMulticlass,
        classData,
        unionCantrips,
      }),
    [character, classLevels, grantedSpells, hasRitualCaster, isMulticlass, classData, unionCantrips],
  );
  const spellsByLevel = useMemo(() => groupSpellEntriesByLevel(characterSpells), [characterSpells]);

  return {
    classLevels,
    isMulticlass,
    castingClasses,
    activeFeatKeys,
    featChoicesFor,
    limitsByClass,
    unionCantrips,
    grantedSpells,
    ownedSpellKeys,
    concentrationSpellKeys,
    ritualSpellKeys,
    hasRitualCaster,
    characterSpells,
    spellsByLevel,
  };
}

/** Feat spellcasting shown in the global feat section (Magic Initiate has its own picker). */
export function useGlobalFeatSpellcasting(
  activeFeatKeys: string[],
  featChoicesFor: ReturnType<typeof featChoicesResolverForCharacter>,
) {
  const { derived } = useCharacter();
  const { abilityModifiers, proficiencyBonus } = derived;
  const entries = useMemo(
    () =>
      buildFeatSpellcastingEntries({ activeFeatKeys, featChoicesFor, abilityModifiers, proficiencyBonus }).filter(
        (entry) => !isMagicInitiateFeatKey(entry.featKey),
      ),
    [activeFeatKeys, featChoicesFor, abilityModifiers, proficiencyBonus],
  );
  const useTrackers = useMemo(
    () =>
      buildFeatSpellUseTrackers({ activeFeatKeys, featChoicesFor, proficiencyBonus }).filter(
        (tracker) => !isMagicInitiateFeatKey(tracker.featKey),
      ),
    [activeFeatKeys, featChoicesFor, proficiencyBonus],
  );
  return { entries, useTrackers };
}

/** Pickers and options for a character with a single class. */
export function useSingleClassSpellPicks(input: {
  isMulticlass: boolean;
  classLevels: ReturnType<typeof resolvedClassLevels>;
  ownedSpellKeys: Set<string>;
  unionCantrips: string[];
}) {
  const { character, derived } = useCharacter();
  const { spellcasting, classData, abilityModifiers } = derived;
  const { isMulticlass, classLevels, ownedSpellKeys, unionCantrips } = input;

  const primarySubclassKey = character.classKey ? subclassKeyForClass(character, character.classKey) : null;
  const subclassData = useMemo(
    () => findSubclass(character.classKey, primarySubclassKey),
    [character.classKey, primarySubclassKey],
  );
  const hasSubclassSpellcasting = grantSpellcastingEffect(subclassData, character.level) != null;
  const limits = useMemo(
    () =>
      spellPickLimitsForClass(
        classData ?? null,
        abilityModifiers,
        character.level,
        character.classFeatureChoices,
        subclassData,
      ),
    [classData, abilityModifiers, character.level, character.classFeatureChoices, subclassData],
  );
  const listMode = singleClassListMode(limits, classData);
  const isWizard = listMode === "spellbook";
  const cantripOptions = useMemo(
    () => cantripPickOptions(character, classLevels, ownedSpellKeys, unionCantrips),
    [classLevels, character, ownedSpellKeys, unionCantrips],
  );
  const cantripMax = spellcasting?.cantripsKnown ?? limits.cantripSlots;
  const showCantripUnionPicker = !isMulticlass && cantripMax > 0;
  const showPickers = !isMulticlass && spellcasting != null && (listMode != null || hasSubclassSpellcasting);

  return {
    limits,
    listMode,
    isWizard,
    hasSubclassSpellcasting,
    cantripOptions,
    cantripMax,
    showCantripUnionPicker,
    showPickers,
    showChoices: showCantripUnionPicker || showPickers,
    ...singleClassSpellbookOptions({
      character,
      classData,
      subclassData,
      primarySubclassKey,
      isWizard,
      ownedSpellKeys,
    }),
  };
}

export type SingleClassSpellPicks = ReturnType<typeof useSingleClassSpellPicks>;
