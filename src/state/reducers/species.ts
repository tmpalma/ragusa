import { type Character, type CharacterAction, clampClassFeatureUses, clearSpeciesFields, derivedAbilityModifiers, humanVersatileFeatState, mergedProficientToolsFor, retainSpeciesSkillPicksForSpecies, speciesContributionsFor, speciesDataFor, takenSkillsForSpeciesPicks, withMergedSkills, withUpdatedSkills } from "../characterState";
import type { TableRules } from "../../domain/tableRules";
import type { ActionOf } from "./types";
import { applySpeciesSkillPick, buildSpeciesFeatureUseTrackers, collectSpeciesFeatureContributions, initialSpeciesSkillPicks, isValidSpeciesCantripChoice, resolveSpeciesCantripChoice, speciesCantripChoiceDefault, speciesCantripChoiceListClassKey, speciesSkillPickCount, speciesToolPickCount } from "../../domain/speciesFeatures";
import { findByKey, SPECIES } from "../../data";
import { ALL_TOOL_OPTIONS, applyToolPick, initialToolPicks } from "../../domain/toolPicks";
import { allFeatProficiencyPicksForCharacter } from "../../domain/featEffects";

function handleSetSpecies(state: Character, action: ActionOf<"SET_SPECIES">): Character {
  const contributions = collectSpeciesFeatureContributions(
    findByKey(SPECIES, action.key),
    null,
    state.level,
    {},
  );
  const speciesSkillPicks = initialSpeciesSkillPicks(speciesSkillPickCount(contributions));
  const speciesToolPicks = initialToolPicks(speciesToolPickCount(contributions));
  const versatileFeat = humanVersatileFeatState(
    action.key,
    state.speciesKey,
    state.extraFeats,
    state.extraFeatChoices,
  );
  return withMergedSkills(
    {
      ...state,
      speciesKey: action.key,
      ...clearSpeciesFields(),
      speciesSkillPicks,
      speciesToolPicks,
      ...versatileFeat,
    },
    { speciesSkillPicks, speciesToolPicks },
  );
}

function handleSetSpeciesLineage(state: Character, action: ActionOf<"SET_SPECIES_LINEAGE">): Character {
  const speciesSkillPicks = retainSpeciesSkillPicksForSpecies(state, state.speciesKey, action.key);
  return withMergedSkills(
    {
      ...state,
      speciesLineageKey: action.key,
      speciesFeatureUses: {},
      speciesFeatureChoices: {},
      speciesCantripSwapAvailable: {},
      speciesSkillPicks,
    },
    { speciesSkillPicks },
  );
}

function handleSetSpeciesSpellcastingAbility(state: Character, action: ActionOf<"SET_SPECIES_SPELLCASTING_ABILITY">): Character {
  return { ...state, speciesSpellcastingAbility: action.ability };
}

function handleSetSpeciesSize(state: Character, action: ActionOf<"SET_SPECIES_SIZE">): Character {
  return { ...state, speciesSize: action.size };
}

function handleSetSpeciesFeatureChoice(state: Character, action: ActionOf<"SET_SPECIES_FEATURE_CHOICE">): Character {
  const speciesData = speciesDataFor(state);
  const listClassKey = speciesCantripChoiceListClassKey(
    speciesData,
    state.speciesLineageKey,
    action.choiceKey,
  );
  if (!listClassKey) return state;
  const defaultSpellKey = speciesCantripChoiceDefault(
    speciesData,
    state.speciesLineageKey,
    action.choiceKey,
  );
  if (!defaultSpellKey) return state;
  const effectiveCurrent = resolveSpeciesCantripChoice(
    state.speciesFeatureChoices,
    action.choiceKey,
    defaultSpellKey,
  );
  const speciesFeatureChoices = { ...state.speciesFeatureChoices };
  let speciesCantripSwapAvailable = state.speciesCantripSwapAvailable;
  if (action.spellKey == null) {
    if (action.choiceKey in speciesFeatureChoices && !speciesCantripSwapAvailable[action.choiceKey]) {
      return state;
    }
    delete speciesFeatureChoices[action.choiceKey];
  } else if (isValidSpeciesCantripChoice(listClassKey, action.spellKey)) {
    if (action.spellKey !== effectiveCurrent && !speciesCantripSwapAvailable[action.choiceKey]) {
      return state;
    }
    speciesFeatureChoices[action.choiceKey] = action.spellKey;
    if (action.spellKey !== effectiveCurrent) {
      speciesCantripSwapAvailable = {
        ...speciesCantripSwapAvailable,
        [action.choiceKey]: false,
      };
    }
  } else {
    return state;
  }
  return { ...state, speciesFeatureChoices, speciesCantripSwapAvailable };
}

function handleSetSpeciesSkillPick(state: Character, action: ActionOf<"SET_SPECIES_SKILL_PICK">): Character {
  const contributions = speciesContributionsFor(state);
  const count = speciesSkillPickCount(contributions);
  if (action.index < 0 || action.index >= count) return state;
  const speciesSkillPicks = applySpeciesSkillPick(
    state.speciesSkillPicks.length === count
      ? state.speciesSkillPicks
      : initialSpeciesSkillPicks(count),
    action.index,
    action.skill,
    contributions.skillPickOptions,
    takenSkillsForSpeciesPicks(state, action.index),
  );
  if (!speciesSkillPicks) return state;
  return withUpdatedSkills(state, { speciesSkillPicks });
}

function handleSetSpeciesToolPick(state: Character, action: ActionOf<"SET_SPECIES_TOOL_PICK">): Character {
  const contributions = speciesContributionsFor(state);
  const count = speciesToolPickCount(contributions);
  if (action.index < 0 || action.index >= count) return state;
  const takenTools = mergedProficientToolsFor(
    state.backgroundToolPicks,
    state.classToolPicks,
    allFeatProficiencyPicksForCharacter(state),
    state.speciesToolPicks,
  );
  const speciesToolPicks = applyToolPick(
    state.speciesToolPicks.length === count ? state.speciesToolPicks : initialToolPicks(count),
    action.index,
    action.tool,
    ALL_TOOL_OPTIONS,
    takenTools,
  );
  if (!speciesToolPicks) return state;
  return withUpdatedSkills(state, { speciesToolPicks });
}

function handleSetSpeciesFeatureUses(state: Character, action: ActionOf<"SET_SPECIES_FEATURE_USES">): Character {
  const speciesData = speciesDataFor(state);
  if (!speciesData) return state;
  const trackers = buildSpeciesFeatureUseTrackers(
    speciesData,
    state.speciesLineageKey,
    state.level,
    derivedAbilityModifiers(state),
  );
  const tracker = trackers.find((entry) => entry.featureKey === action.featureKey);
  if (!tracker) return state;
  const value = clampClassFeatureUses(Math.round(action.value), tracker.maxUses);
  if (value === tracker.maxUses) {
    if (!(action.featureKey in state.speciesFeatureUses)) return state;
    const { [action.featureKey]: _removed, ...rest } = state.speciesFeatureUses;
    return { ...state, speciesFeatureUses: rest };
  }
  if (state.speciesFeatureUses[action.featureKey] === value) return state;
  return {
    ...state,
    speciesFeatureUses: { ...state.speciesFeatureUses, [action.featureKey]: value },
  };
}

export function reduceSpeciesActions(
  state: Character,
  action: CharacterAction,
  _tableRules: TableRules,
): Character | undefined {
  switch (action.type) {
    case "SET_SPECIES":
      return handleSetSpecies(state, action);
    case "SET_SPECIES_LINEAGE":
      return handleSetSpeciesLineage(state, action);
    case "SET_SPECIES_SPELLCASTING_ABILITY":
      return handleSetSpeciesSpellcastingAbility(state, action);
    case "SET_SPECIES_SIZE":
      return handleSetSpeciesSize(state, action);
    case "SET_SPECIES_FEATURE_CHOICE":
      return handleSetSpeciesFeatureChoice(state, action);
    case "SET_SPECIES_SKILL_PICK":
      return handleSetSpeciesSkillPick(state, action);
    case "SET_SPECIES_TOOL_PICK":
      return handleSetSpeciesToolPick(state, action);
    case "SET_SPECIES_FEATURE_USES":
      return handleSetSpeciesFeatureUses(state, action);
    default:
      return undefined;
  }
}
