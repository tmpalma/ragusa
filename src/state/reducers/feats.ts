import { abilityScoresBeforeFeats, allowedFeatCantripOptions, allowedFeatLevel1Options, type Character, type CharacterAction, clampClassFeatureUses, featProficiencyOptionContext, featWeaponProficiencyGrants, maxFeatUsesForStorageKey, takenSkillsForFeatProficiencyPicks, takenToolsForFeatProficiencyPicks, withPrunedFeatSpellUses, withUpdatedSkills } from "../characterState";
import type { TableRules } from "../../domain/tableRules";
import type { ActionOf } from "./types";
import { applyFeatProficiencyPick, EMPTY_FEAT_CHOICES, featAbilityIncreaseEffect, featDamageTypeOptions, featGrantSpellsEffect, featNeedsWeaponMasteryPick, initialFeatChoicesForFeat, isValidFeatDamageTypePick, padFeatChoicesForFeat, validateAbilityIncreases } from "../../domain/featEffects";
import { proficiencyBonusForLevel } from "../../domain/proficiency";
import type { AbilityId } from "../../data/types";
import { applySpellPick } from "../../domain/spellSelection";
import { CLASSES, findByKey } from "../../data";
import { collectClassFeatureContributions, isFightingStyleFeatAllowedForClass, isValidFeatWeaponMasteryPick } from "../../domain/classFeatures";
import { humanVersatileFeatCount } from "../../domain/speciesFeatures";
import { classFeatGrantLevels } from "../../domain/classGrantedFeats";

function handleSetFeat(state: Character, action: ActionOf<"SET_FEAT">): Character {
  if (state.featKey === action.key && state.featTouched) return state;
  const featChoices = initialFeatChoicesForFeat(action.key, proficiencyBonusForLevel(state.level));
  const next = withUpdatedSkills(state, { featChoices }, { extra: { featKey: action.key, featTouched: true, featChoices } });
  return withPrunedFeatSpellUses(next);
}

function handleSetFeatProficiencyPick(state: Character, action: ActionOf<"SET_FEAT_PROFICIENCY_PICK">): Character {
  const featKey = state.featKey ?? "";
  const proficiencyPicks = applyFeatProficiencyPick(
    state.featChoices.proficiencyPicks,
    action.index,
    action.pick,
    takenSkillsForFeatProficiencyPicks(state, state.featChoices.proficiencyPicks, action.index),
    takenToolsForFeatProficiencyPicks(state.featChoices.proficiencyPicks, action.index),
    state.featKey ? featProficiencyOptionContext(state, featKey) : {},
  );
  if (!proficiencyPicks) return state;
  const featChoices = { ...state.featChoices, proficiencyPicks };
  return withUpdatedSkills(state, { featChoices });
}

function handleSetFeatAbilityIncreases(state: Character, action: ActionOf<"SET_FEAT_ABILITY_INCREASES">): Character {
  const effect = featAbilityIncreaseEffect(state.featKey);
  if (!effect) return state;
  const abilityIncreases = validateAbilityIncreases(
    effect,
    abilityScoresBeforeFeats(state),
    action.abilityIncreases,
  );
  if (!abilityIncreases) return state;
  return { ...state, featChoices: { ...state.featChoices, abilityIncreases } };
}

function handleSetFeatSpellcastingAbility(state: Character, action: ActionOf<"SET_FEAT_SPELLCASTING_ABILITY">): Character {
  if (!state.featKey || !featGrantSpellsEffect(state.featKey)) return state;
  const allowed: AbilityId[] = ["int", "wis", "cha"];
  if (action.ability != null && !allowed.includes(action.ability)) return state;
  if (state.featChoices.spellcastingAbility === action.ability) return state;
  return { ...state, featChoices: { ...state.featChoices, spellcastingAbility: action.ability } };
}

function handleSetFeatCantripPick(state: Character, action: ActionOf<"SET_FEAT_CANTRIP_PICK">): Character {
  if (!state.featKey) return state;
  const paddedChoices = padFeatChoicesForFeat(state.featChoices, state.featKey, proficiencyBonusForLevel(state.level));
  const allowed = allowedFeatCantripOptions(state, state.featKey, action.index, { kind: "origin" });
  const cantripPicks = applySpellPick(paddedChoices.cantripPicks, action.index, action.spellKey, allowed);
  if (!cantripPicks) return state;
  const next = { ...state, featChoices: { ...paddedChoices, cantripPicks } };
  return withPrunedFeatSpellUses(next);
}

function handleSetFeatSpellPick(state: Character, action: ActionOf<"SET_FEAT_SPELL_PICK">): Character {
  if (!state.featKey) return state;
  const paddedChoices = padFeatChoicesForFeat(state.featChoices, state.featKey, proficiencyBonusForLevel(state.level));
  const allowed = allowedFeatLevel1Options(state, state.featKey, action.index, { kind: "origin" });
  const spellPicks = applySpellPick(paddedChoices.spellPicks, action.index, action.spellKey, allowed);
  if (!spellPicks) return state;
  const next = { ...state, featChoices: { ...paddedChoices, spellPicks } };
  return withPrunedFeatSpellUses(next);
}

function handleSetFeatDamageType(state: Character, action: ActionOf<"SET_FEAT_DAMAGE_TYPE">): Character {
  if (!state.featKey || featDamageTypeOptions(state.featKey).length === 0) return state;
  if (!isValidFeatDamageTypePick(state.featKey, action.damageType)) return state;
  if (state.featChoices.damageTypePick === action.damageType) return state;
  return { ...state, featChoices: { ...state.featChoices, damageTypePick: action.damageType } };
}

function handleSetFeatWeaponMasteryPick(state: Character, action: ActionOf<"SET_FEAT_WEAPON_MASTERY_PICK">): Character {
  if (!state.featKey || !featNeedsWeaponMasteryPick(state.featKey)) return state;
  const classData = findByKey(CLASSES, state.classKey);
  if (!isValidFeatWeaponMasteryPick(action.weaponKey, classData, featWeaponProficiencyGrants(state))) return state;
  if (state.featChoices.weaponMasteryPick === action.weaponKey) return state;
  return { ...state, featChoices: { ...state.featChoices, weaponMasteryPick: action.weaponKey } };
}

function handleSetFeatSpellUses(state: Character, action: ActionOf<"SET_FEAT_SPELL_USES">): Character {
  const storageKey = action.featKey;
  const maxUses = maxFeatUsesForStorageKey(state, storageKey);
  if (maxUses == null) return state;
  const value = clampClassFeatureUses(Math.round(action.value), maxUses);
  if (value === maxUses) {
    if (!(storageKey in state.featSpellUses)) return state;
    const { [storageKey]: _removed, ...rest } = state.featSpellUses;
    return { ...state, featSpellUses: rest };
  }
  if (state.featSpellUses[storageKey] === value) return state;
  return { ...state, featSpellUses: { ...state.featSpellUses, [storageKey]: value } };
}

function handleSetExtraFeat(state: Character, action: ActionOf<"SET_EXTRA_FEAT">): Character {
  if (humanVersatileFeatCount(state.speciesKey, state.level) === 0) return state;
  const extraFeats = action.key ? [action.key] : [];
  const extraFeatChoices = action.key ? [initialFeatChoicesForFeat(action.key, proficiencyBonusForLevel(state.level))] : [];
  if (
    state.extraFeats.length === extraFeats.length &&
    state.extraFeats.every((key, index) => key === extraFeats[index])
  ) {
    return state;
  }
  const next = withUpdatedSkills(state, {}, { extra: { extraFeats, extraFeatChoices } });
  return withPrunedFeatSpellUses(next);
}

function handleSetExtraFeatProficiencyPick(state: Character, action: ActionOf<"SET_EXTRA_FEAT_PROFICIENCY_PICK">): Character {
  if (action.featIndex < 0 || action.featIndex >= state.extraFeats.length) return state;
  const currentChoices = state.extraFeatChoices[action.featIndex] ?? EMPTY_FEAT_CHOICES;
  const featKey = state.extraFeats[action.featIndex];
  const proficiencyPicks = applyFeatProficiencyPick(
    currentChoices.proficiencyPicks,
    action.pickIndex,
    action.pick,
    takenSkillsForFeatProficiencyPicks(state, currentChoices.proficiencyPicks, action.pickIndex),
    takenToolsForFeatProficiencyPicks(currentChoices.proficiencyPicks, action.pickIndex),
    featProficiencyOptionContext(state, featKey),
  );
  if (!proficiencyPicks) return state;
  const extraFeatChoices = [...state.extraFeatChoices];
  extraFeatChoices[action.featIndex] = { ...currentChoices, proficiencyPicks };
  return withUpdatedSkills(state, {}, { extra: { extraFeatChoices } });
}

function handleSetExtraFeatAbilityIncreases(state: Character, action: ActionOf<"SET_EXTRA_FEAT_ABILITY_INCREASES">): Character {
  if (action.featIndex < 0 || action.featIndex >= state.extraFeats.length) return state;
  const featKey = state.extraFeats[action.featIndex];
  const effect = featAbilityIncreaseEffect(featKey);
  if (!effect) return state;
  const abilityIncreases = validateAbilityIncreases(
    effect,
    abilityScoresBeforeFeats(state),
    action.abilityIncreases,
  );
  if (!abilityIncreases) return state;
  const extraFeatChoices = [...state.extraFeatChoices];
  const currentChoices = extraFeatChoices[action.featIndex] ?? EMPTY_FEAT_CHOICES;
  extraFeatChoices[action.featIndex] = { ...currentChoices, abilityIncreases };
  return { ...state, extraFeatChoices };
}

function handleSetExtraFeatSpellcastingAbility(state: Character, action: ActionOf<"SET_EXTRA_FEAT_SPELLCASTING_ABILITY">): Character {
  if (action.featIndex < 0 || action.featIndex >= state.extraFeats.length) return state;
  const featKey = state.extraFeats[action.featIndex];
  if (!featGrantSpellsEffect(featKey)) return state;
  const allowed: AbilityId[] = ["int", "wis", "cha"];
  if (action.ability != null && !allowed.includes(action.ability)) return state;
  const currentChoices = state.extraFeatChoices[action.featIndex] ?? EMPTY_FEAT_CHOICES;
  if (currentChoices.spellcastingAbility === action.ability) return state;
  const extraFeatChoices = [...state.extraFeatChoices];
  extraFeatChoices[action.featIndex] = { ...currentChoices, spellcastingAbility: action.ability };
  return { ...state, extraFeatChoices };
}

function handleSetExtraFeatCantripPick(state: Character, action: ActionOf<"SET_EXTRA_FEAT_CANTRIP_PICK">): Character {
  if (action.featIndex < 0 || action.featIndex >= state.extraFeats.length) return state;
  const featKey = state.extraFeats[action.featIndex];
  const currentChoices = padFeatChoicesForFeat(
    state.extraFeatChoices[action.featIndex] ?? EMPTY_FEAT_CHOICES,
    featKey,
    proficiencyBonusForLevel(state.level),
  );
  const allowed = allowedFeatCantripOptions(state, featKey, action.pickIndex, {
    kind: "versatile",
    index: action.featIndex,
  });
  const cantripPicks = applySpellPick(currentChoices.cantripPicks, action.pickIndex, action.spellKey, allowed);
  if (!cantripPicks) return state;
  const extraFeatChoices = [...state.extraFeatChoices];
  extraFeatChoices[action.featIndex] = { ...currentChoices, cantripPicks };
  const next = { ...state, extraFeatChoices };
  return withPrunedFeatSpellUses(next);
}

function handleSetExtraFeatSpellPick(state: Character, action: ActionOf<"SET_EXTRA_FEAT_SPELL_PICK">): Character {
  if (action.featIndex < 0 || action.featIndex >= state.extraFeats.length) return state;
  const featKey = state.extraFeats[action.featIndex];
  const currentChoices = padFeatChoicesForFeat(
    state.extraFeatChoices[action.featIndex] ?? EMPTY_FEAT_CHOICES,
    featKey,
    proficiencyBonusForLevel(state.level),
  );
  const allowed = allowedFeatLevel1Options(state, featKey, action.pickIndex, {
    kind: "versatile",
    index: action.featIndex,
  });
  const spellPicks = applySpellPick(currentChoices.spellPicks, action.pickIndex, action.spellKey, allowed);
  if (!spellPicks) return state;
  const extraFeatChoices = [...state.extraFeatChoices];
  extraFeatChoices[action.featIndex] = { ...currentChoices, spellPicks };
  const next = { ...state, extraFeatChoices };
  return withPrunedFeatSpellUses(next);
}

function handleSetExtraFeatDamageType(state: Character, action: ActionOf<"SET_EXTRA_FEAT_DAMAGE_TYPE">): Character {
  if (action.featIndex < 0 || action.featIndex >= state.extraFeats.length) return state;
  const featKey = state.extraFeats[action.featIndex];
  if (featDamageTypeOptions(featKey).length === 0) return state;
  if (!isValidFeatDamageTypePick(featKey, action.damageType)) return state;
  const currentChoices = state.extraFeatChoices[action.featIndex] ?? EMPTY_FEAT_CHOICES;
  if (currentChoices.damageTypePick === action.damageType) return state;
  const extraFeatChoices = [...state.extraFeatChoices];
  extraFeatChoices[action.featIndex] = { ...currentChoices, damageTypePick: action.damageType };
  return { ...state, extraFeatChoices };
}

function handleSetExtraFeatWeaponMasteryPick(state: Character, action: ActionOf<"SET_EXTRA_FEAT_WEAPON_MASTERY_PICK">): Character {
  if (action.featIndex < 0 || action.featIndex >= state.extraFeats.length) return state;
  const featKey = state.extraFeats[action.featIndex];
  if (!featNeedsWeaponMasteryPick(featKey)) return state;
  const classData = findByKey(CLASSES, state.classKey);
  if (!isValidFeatWeaponMasteryPick(action.weaponKey, classData, featWeaponProficiencyGrants(state))) return state;
  const currentChoices = state.extraFeatChoices[action.featIndex] ?? EMPTY_FEAT_CHOICES;
  if (currentChoices.weaponMasteryPick === action.weaponKey) return state;
  const extraFeatChoices = [...state.extraFeatChoices];
  extraFeatChoices[action.featIndex] = { ...currentChoices, weaponMasteryPick: action.weaponKey };
  return { ...state, extraFeatChoices };
}

function handleSetFightingStyleFeat(state: Character, action: ActionOf<"SET_FIGHTING_STYLE_FEAT">): Character {
  if (!collectClassFeatureContributions(state.classKey, state.level).hasFightingStyleFeature) return state;
  if (action.key === state.fightingStyleFeatKey) return state;
  if (action.key != null && !isFightingStyleFeatAllowedForClass(state.classKey, action.key)) return state;
  const fightingStyleFeatChoices = initialFeatChoicesForFeat(action.key, proficiencyBonusForLevel(state.level));
  return withPrunedFeatSpellUses({ ...state, fightingStyleFeatKey: action.key, fightingStyleFeatChoices });
}

function handleSetFightingStyleFeatSpellcastingAbility(state: Character, action: ActionOf<"SET_FIGHTING_STYLE_FEAT_SPELLCASTING_ABILITY">): Character {
  if (!state.fightingStyleFeatKey) return state;
  if (state.fightingStyleFeatChoices.spellcastingAbility === action.ability) return state;
  return {
    ...state,
    fightingStyleFeatChoices: { ...state.fightingStyleFeatChoices, spellcastingAbility: action.ability },
  };
}

function handleSetFightingStyleFeatCantripPick(state: Character, action: ActionOf<"SET_FIGHTING_STYLE_FEAT_CANTRIP_PICK">): Character {
  if (!state.fightingStyleFeatKey) return state;
  const allowed = allowedFeatCantripOptions(state, state.fightingStyleFeatKey, action.index);
  const cantripPicks = applySpellPick(state.fightingStyleFeatChoices.cantripPicks, action.index, action.spellKey, allowed);
  if (!cantripPicks) return state;
  const next = { ...state, fightingStyleFeatChoices: { ...state.fightingStyleFeatChoices, cantripPicks } };
  return withPrunedFeatSpellUses(next);
}

function handleSetFightingStyleFeatDamageType(state: Character, action: ActionOf<"SET_FIGHTING_STYLE_FEAT_DAMAGE_TYPE">): Character {
  if (!state.fightingStyleFeatKey || featDamageTypeOptions(state.fightingStyleFeatKey).length === 0) return state;
  if (!isValidFeatDamageTypePick(state.fightingStyleFeatKey, action.damageType)) return state;
  if (state.fightingStyleFeatChoices.damageTypePick === action.damageType) return state;
  return {
    ...state,
    fightingStyleFeatChoices: { ...state.fightingStyleFeatChoices, damageTypePick: action.damageType },
  };
}

function handleSetFightingStyleFeatWeaponMasteryPick(state: Character, action: ActionOf<"SET_FIGHTING_STYLE_FEAT_WEAPON_MASTERY_PICK">): Character {
  if (!state.fightingStyleFeatKey || !featNeedsWeaponMasteryPick(state.fightingStyleFeatKey)) return state;
  const classData = findByKey(CLASSES, state.classKey);
  if (!isValidFeatWeaponMasteryPick(action.weaponKey, classData, featWeaponProficiencyGrants(state))) return state;
  if (state.fightingStyleFeatChoices.weaponMasteryPick === action.weaponKey) return state;
  return {
    ...state,
    fightingStyleFeatChoices: { ...state.fightingStyleFeatChoices, weaponMasteryPick: action.weaponKey },
  };
}

function handleSetClassGrantedFeat(state: Character, action: ActionOf<"SET_CLASS_GRANTED_FEAT">): Character {
  const classData = findByKey(CLASSES, state.classKey);
  if (!classFeatGrantLevels(classData, state.level).includes(action.level)) return state;
  if (action.key === state.classGrantedFeats[action.level]) return state;
  const classGrantedFeats = { ...state.classGrantedFeats };
  const classGrantedFeatChoices = { ...state.classGrantedFeatChoices };
  if (action.key) {
    classGrantedFeats[action.level] = action.key;
    classGrantedFeatChoices[action.level] = initialFeatChoicesForFeat(action.key, proficiencyBonusForLevel(state.level));
  } else {
    delete classGrantedFeats[action.level];
    delete classGrantedFeatChoices[action.level];
  }
  const next = withUpdatedSkills(state, {}, { extra: { classGrantedFeats, classGrantedFeatChoices } });
  return withPrunedFeatSpellUses(next);
}

function handleSetClassGrantedFeatProficiencyPick(state: Character, action: ActionOf<"SET_CLASS_GRANTED_FEAT_PROFICIENCY_PICK">): Character {
  const featKey = state.classGrantedFeats[action.level];
  if (!featKey) return state;
  const currentChoices = state.classGrantedFeatChoices[action.level] ?? EMPTY_FEAT_CHOICES;
  const proficiencyPicks = applyFeatProficiencyPick(
    currentChoices.proficiencyPicks,
    action.pickIndex,
    action.pick,
    takenSkillsForFeatProficiencyPicks(state, currentChoices.proficiencyPicks, action.pickIndex),
    takenToolsForFeatProficiencyPicks(currentChoices.proficiencyPicks, action.pickIndex),
    featProficiencyOptionContext(state, featKey),
  );
  if (!proficiencyPicks) return state;
  const classGrantedFeatChoices = {
    ...state.classGrantedFeatChoices,
    [action.level]: { ...currentChoices, proficiencyPicks },
  };
  return withUpdatedSkills(state, {}, { extra: { classGrantedFeatChoices } });
}

function handleSetClassGrantedFeatAbilityIncreases(state: Character, action: ActionOf<"SET_CLASS_GRANTED_FEAT_ABILITY_INCREASES">): Character {
  const featKey = state.classGrantedFeats[action.level];
  const effect = featAbilityIncreaseEffect(featKey);
  if (!effect) return state;
  const abilityIncreases = validateAbilityIncreases(
    effect,
    abilityScoresBeforeFeats(state),
    action.abilityIncreases,
  );
  if (!abilityIncreases) return state;
  const currentChoices = state.classGrantedFeatChoices[action.level] ?? EMPTY_FEAT_CHOICES;
  const classGrantedFeatChoices = {
    ...state.classGrantedFeatChoices,
    [action.level]: { ...currentChoices, abilityIncreases },
  };
  return { ...state, classGrantedFeatChoices };
}

function handleSetClassGrantedFeatSpellcastingAbility(state: Character, action: ActionOf<"SET_CLASS_GRANTED_FEAT_SPELLCASTING_ABILITY">): Character {
  const featKey = state.classGrantedFeats[action.level];
  if (!featKey || !featGrantSpellsEffect(featKey)) return state;
  const allowed: AbilityId[] = ["int", "wis", "cha"];
  if (action.ability != null && !allowed.includes(action.ability)) return state;
  const currentChoices = state.classGrantedFeatChoices[action.level] ?? EMPTY_FEAT_CHOICES;
  if (currentChoices.spellcastingAbility === action.ability) return state;
  const classGrantedFeatChoices = {
    ...state.classGrantedFeatChoices,
    [action.level]: { ...currentChoices, spellcastingAbility: action.ability },
  };
  return { ...state, classGrantedFeatChoices };
}

function handleSetClassGrantedFeatCantripPick(state: Character, action: ActionOf<"SET_CLASS_GRANTED_FEAT_CANTRIP_PICK">): Character {
  const featKey = state.classGrantedFeats[action.level];
  if (!featKey) return state;
  const currentChoices = padFeatChoicesForFeat(
    state.classGrantedFeatChoices[action.level] ?? EMPTY_FEAT_CHOICES,
    featKey,
    proficiencyBonusForLevel(state.level),
  );
  const allowed = allowedFeatCantripOptions(state, featKey, action.pickIndex, {
    kind: "classGrant",
    level: action.level,
  });
  const cantripPicks = applySpellPick(currentChoices.cantripPicks, action.pickIndex, action.spellKey, allowed);
  if (!cantripPicks) return state;
  const classGrantedFeatChoices = {
    ...state.classGrantedFeatChoices,
    [action.level]: { ...currentChoices, cantripPicks },
  };
  const next = { ...state, classGrantedFeatChoices };
  return withPrunedFeatSpellUses(next);
}

function handleSetClassGrantedFeatSpellPick(state: Character, action: ActionOf<"SET_CLASS_GRANTED_FEAT_SPELL_PICK">): Character {
  const featKey = state.classGrantedFeats[action.level];
  if (!featKey) return state;
  const currentChoices = padFeatChoicesForFeat(
    state.classGrantedFeatChoices[action.level] ?? EMPTY_FEAT_CHOICES,
    featKey,
    proficiencyBonusForLevel(state.level),
  );
  const allowed = allowedFeatLevel1Options(state, featKey, action.pickIndex, {
    kind: "classGrant",
    level: action.level,
  });
  const spellPicks = applySpellPick(currentChoices.spellPicks, action.pickIndex, action.spellKey, allowed);
  if (!spellPicks) return state;
  const classGrantedFeatChoices = {
    ...state.classGrantedFeatChoices,
    [action.level]: { ...currentChoices, spellPicks },
  };
  const next = { ...state, classGrantedFeatChoices };
  return withPrunedFeatSpellUses(next);
}

function handleSetClassGrantedFeatDamageType(state: Character, action: ActionOf<"SET_CLASS_GRANTED_FEAT_DAMAGE_TYPE">): Character {
  const featKey = state.classGrantedFeats[action.level];
  if (!featKey || featDamageTypeOptions(featKey).length === 0) return state;
  if (!isValidFeatDamageTypePick(featKey, action.damageType)) return state;
  const currentChoices = state.classGrantedFeatChoices[action.level] ?? EMPTY_FEAT_CHOICES;
  if (currentChoices.damageTypePick === action.damageType) return state;
  const classGrantedFeatChoices = {
    ...state.classGrantedFeatChoices,
    [action.level]: { ...currentChoices, damageTypePick: action.damageType },
  };
  return { ...state, classGrantedFeatChoices };
}

function handleSetClassGrantedFeatWeaponMasteryPick(state: Character, action: ActionOf<"SET_CLASS_GRANTED_FEAT_WEAPON_MASTERY_PICK">): Character {
  const featKey = state.classGrantedFeats[action.level];
  if (!featKey || !featNeedsWeaponMasteryPick(featKey)) return state;
  const classData = findByKey(CLASSES, state.classKey);
  if (!isValidFeatWeaponMasteryPick(action.weaponKey, classData, featWeaponProficiencyGrants(state))) return state;
  const currentChoices = state.classGrantedFeatChoices[action.level] ?? EMPTY_FEAT_CHOICES;
  if (currentChoices.weaponMasteryPick === action.weaponKey) return state;
  const classGrantedFeatChoices = {
    ...state.classGrantedFeatChoices,
    [action.level]: { ...currentChoices, weaponMasteryPick: action.weaponKey },
  };
  return { ...state, classGrantedFeatChoices };
}

export function reduceOriginFeatActions(
  state: Character,
  action: CharacterAction,
  _tableRules: TableRules,
): Character | undefined {
  switch (action.type) {
    case "SET_FEAT":
      return handleSetFeat(state, action);
    case "SET_FEAT_PROFICIENCY_PICK":
      return handleSetFeatProficiencyPick(state, action);
    case "SET_FEAT_ABILITY_INCREASES":
      return handleSetFeatAbilityIncreases(state, action);
    case "SET_FEAT_SPELLCASTING_ABILITY":
      return handleSetFeatSpellcastingAbility(state, action);
    case "SET_FEAT_CANTRIP_PICK":
      return handleSetFeatCantripPick(state, action);
    case "SET_FEAT_SPELL_PICK":
      return handleSetFeatSpellPick(state, action);
    case "SET_FEAT_DAMAGE_TYPE":
      return handleSetFeatDamageType(state, action);
    case "SET_FEAT_WEAPON_MASTERY_PICK":
      return handleSetFeatWeaponMasteryPick(state, action);
    case "SET_FEAT_SPELL_USES":
      return handleSetFeatSpellUses(state, action);
    case "SET_EXTRA_FEAT":
      return handleSetExtraFeat(state, action);
    case "SET_EXTRA_FEAT_PROFICIENCY_PICK":
      return handleSetExtraFeatProficiencyPick(state, action);
    case "SET_EXTRA_FEAT_ABILITY_INCREASES":
      return handleSetExtraFeatAbilityIncreases(state, action);
    case "SET_EXTRA_FEAT_SPELLCASTING_ABILITY":
      return handleSetExtraFeatSpellcastingAbility(state, action);
    case "SET_EXTRA_FEAT_CANTRIP_PICK":
      return handleSetExtraFeatCantripPick(state, action);
    case "SET_EXTRA_FEAT_SPELL_PICK":
      return handleSetExtraFeatSpellPick(state, action);
    case "SET_EXTRA_FEAT_DAMAGE_TYPE":
      return handleSetExtraFeatDamageType(state, action);
    case "SET_EXTRA_FEAT_WEAPON_MASTERY_PICK":
      return handleSetExtraFeatWeaponMasteryPick(state, action);
    default:
      return undefined;
  }
}

export function reduceGrantedFeatActions(
  state: Character,
  action: CharacterAction,
  _tableRules: TableRules,
): Character | undefined {
  switch (action.type) {
    case "SET_FIGHTING_STYLE_FEAT":
      return handleSetFightingStyleFeat(state, action);
    case "SET_FIGHTING_STYLE_FEAT_SPELLCASTING_ABILITY":
      return handleSetFightingStyleFeatSpellcastingAbility(state, action);
    case "SET_FIGHTING_STYLE_FEAT_CANTRIP_PICK":
      return handleSetFightingStyleFeatCantripPick(state, action);
    case "SET_FIGHTING_STYLE_FEAT_DAMAGE_TYPE":
      return handleSetFightingStyleFeatDamageType(state, action);
    case "SET_FIGHTING_STYLE_FEAT_WEAPON_MASTERY_PICK":
      return handleSetFightingStyleFeatWeaponMasteryPick(state, action);
    case "SET_CLASS_GRANTED_FEAT":
      return handleSetClassGrantedFeat(state, action);
    case "SET_CLASS_GRANTED_FEAT_PROFICIENCY_PICK":
      return handleSetClassGrantedFeatProficiencyPick(state, action);
    case "SET_CLASS_GRANTED_FEAT_ABILITY_INCREASES":
      return handleSetClassGrantedFeatAbilityIncreases(state, action);
    case "SET_CLASS_GRANTED_FEAT_SPELLCASTING_ABILITY":
      return handleSetClassGrantedFeatSpellcastingAbility(state, action);
    case "SET_CLASS_GRANTED_FEAT_CANTRIP_PICK":
      return handleSetClassGrantedFeatCantripPick(state, action);
    case "SET_CLASS_GRANTED_FEAT_SPELL_PICK":
      return handleSetClassGrantedFeatSpellPick(state, action);
    case "SET_CLASS_GRANTED_FEAT_DAMAGE_TYPE":
      return handleSetClassGrantedFeatDamageType(state, action);
    case "SET_CLASS_GRANTED_FEAT_WEAPON_MASTERY_PICK":
      return handleSetClassGrantedFeatWeaponMasteryPick(state, action);
    default:
      return undefined;
  }
}
