import { allFeatProficiencyPickValues, applyLevelFromPath, backgroundSkillIds, type Character, type CharacterAction, classDataFor, hasPactOfTheTomeSelected, mergedWeaponProficiencyGrantsForCharacter, otherSubclassGrantToolPicks, otherTakenToolsInSource, proficientSkillsFor, resolveMulticlassClass, retainBackgroundToolPicksForBackground, retainClassToolPicksForClass, retainSpellPicksForClass, takenExpertSkillsForExpertisePicks, takenSkillsForClassFeaturePicks, takenSkillsForClassPicks, takenSkillsForClassRetain, takenSkillsForMulticlassClassPicks, takenSkillsForSubclassPicks, toolsBeforeSubclassGrants, withAbilityScoreMethod, withClampedClassFeatureUses, withClampedSpellPicks, withClassStandardArray, withMergedSkills, withSyncedWeaponMasteryPicks, withUpdatedSkills, withValidLanguagePicks } from "../characterState";
import type { TableRules } from "../../domain/tableRules";
import type { ActionOf } from "./types";
import { CLASSES, findByKey } from "../../data";
import { applyClassSkillPick, applyExpertiseSkillPick, applySubclassSkillPick, proficientSkillIds, retainValidClassSkillPicks, retainValidExpertiseSkillPicks } from "../../domain/skillPicks";
import { applyWeaponMasteryPick, classFeatureChoiceOptions, classFeatureChoicesAfterParentChange, classFeatureOptionPickCount, classFeatureSkillGrants, clearInvocationCantripChoicesAtIndex, collectClassFeatureContributions, ELDRITCH_INVOCATIONS_CHOICE_KEY, isValidClassFeatureChoice, isValidClassFeatureOptionPick, isValidInvocationCantripChoice, PACT_OF_THE_TOME_SPELL_PICKS_KEY, weaponMasteryPicksForClass } from "../../domain/classFeatures";
import { allFeatSkillPicksForCharacter, derivedAbilityScores, EMPTY_FEAT_CHOICES } from "../../domain/featEffects";
import { effectiveLevelPath, levelPathFromClassKeyAndLevel, resolvedClassLevels, syncCharacterLevelAliases } from "../../domain/classLevels";
import { clearSubclassState, findSubclass, initialSubclassSkillPicks, initialSubclassToolPicks, isValidSubclassFeatureOptionPick, subclassFeatureChoiceOptions, subclassFeatureOptionPickCount, subclassSkillProficiencyCount, subclassStateForSelection, subclassToolChooseCount, subclassToolGrants, subclassToolPickOptionsForSlot, suggestedSubclassToolPicks } from "../../domain/subclasses";
import { clearWildShapeState } from "../../domain/wildShape";
import { retainArtificerStateForLevel } from "../../domain/artificerPlans";
import { maxCharacterLevelFor } from "../../domain/characterLevel";
import { evaluateMulticlassAction } from "../../domain/multiclass";
import { applyToolPick, classToolOptions, classToolSlotCount, initialToolPicks } from "../../domain/toolPicks";
import { initialPactOfTheTomeSpellPicks } from "../../domain/spellSelection";
import { sanitizeAbilityScoreIncreases } from "../../domain/abilityScoreIncreases";
import { mergedClassSkillChoiceGrants } from "../../domain/training";

function handleSetClass(state: Character, action: ActionOf<"SET_CLASS">, tableRules: TableRules): Character {
  const newLevel = state.level > 1 ? 1 : state.level;
  const newLevelPath = action.key ? [action.key] : [];
  const skillChoice = findByKey(CLASSES, action.key)?.skillChoice;
  const takenSkills = takenSkillsForClassRetain(state);
  const classSkillPicks = skillChoice
    ? retainValidClassSkillPicks(state.classSkillPicks, skillChoice.count, skillChoice.options, takenSkills)
    : [];
  const classToolPicks = retainClassToolPicksForClass(
    { ...state, classKey: action.key, classToolsTouched: false },
    action.key,
  );
  const backgroundToolPicks = retainBackgroundToolPicksForBackground(
    { ...state, classKey: action.key, classToolPicks },
    state.backgroundKey,
  );
  const contributions = collectClassFeatureContributions(action.key, newLevel);
  const expertiseSkillPicks = retainValidExpertiseSkillPicks(
    state.expertiseSkillPicks,
    contributions.expertiseCount,
    proficientSkillIds(
      backgroundSkillIds(state),
      classSkillPicks,
      allFeatSkillPicksForCharacter(state),
      state.speciesSkillPicks,
    ),
  );
  const synced = syncCharacterLevelAliases(
    withValidLanguagePicks(
      withClassStandardArray(
        withMergedSkills(
          {
            ...state,
            level: newLevel,
            levelPath: newLevelPath,
            subclassByClass: {},
            pactSlotRemaining: null,
            hitDiceRemaining: {},
            armorClassFormulaKey: null,
            classSkillPicksByClass: {},
            classToolPicksByClass: {},
            cantripPicksByClass: {},
            spellPicksByClass: {},
            spellbookPicksByClass: {},
            fightingStyleFeatKeyByClass: {},
            classFeatureChoicesByClass: {},
            classGrantedFeatsByClass: {},
            weaponMasteryPicks: [],
            weaponMasteryPicksByClass: {},
            classFeatureUses: {},
            classFeaturePoolRemaining: {},
            spellSlotRemaining: {},
            createdSpellSlots: {},
            classToolsTouched: false,
            ...clearSubclassState(),
            classFeatureSkillPicks: {},
            classFeatureChoices: {},
            classFeatureOptionPicks: {},
            classFeatureSpellPicks: {},
            temporaryHitPointsMax: null,
            temporaryHitPointsRemaining: null,
            fightingStyleFeatKey: null,
            fightingStyleFeatChoices: { ...EMPTY_FEAT_CHOICES },
            classGrantedFeats: {},
            classGrantedFeatChoices: {},
            ...clearWildShapeState(),
            ...retainArtificerStateForLevel({ ...state, classKey: action.key }, newLevel),
            ...retainSpellPicksForClass(
              {
                ...state,
                level: newLevel,
                cantripPicks: [],
                spellPicks: [],
                spellbookPicks: [],
                spellbookExtraPicks: [],
              },
              action.key,
            ),
            classKey: action.key,
            classSkillPicks,
            classToolPicks,
            backgroundToolPicks,
            expertiseSkillPicks,
          },
          { classKey: action.key, classSkillPicks, classToolPicks, backgroundToolPicks, expertiseSkillPicks, subclassSkillPicks: [], classFeatureSkillPicks: {} },
        ),
      ),
    ),
  );
  const levelPath = effectiveLevelPath(synced);
  return { ...synced, ...withSyncedWeaponMasteryPicks(synced, tableRules, levelPath) };
}

function handleLevelUp(state: Character, tableRules: TableRules): Character {
  const currentLevelPath = effectiveLevelPath(state);
  if (!state.classKey || currentLevelPath.length === 0) return state;
  if (state.level >= maxCharacterLevelFor(state.classKey)) return state;
  const lastClassKey = currentLevelPath[currentLevelPath.length - 1];
  const levelPath = [...currentLevelPath, lastClassKey];
  return applyLevelFromPath(state, levelPath, tableRules);
}

function handleLevelUpClass(state: Character, action: ActionOf<"LEVEL_UP_CLASS">, tableRules: TableRules): Character {
  const currentLevelPath = effectiveLevelPath(state);
  const result = evaluateMulticlassAction(tableRules, {
    targetClassKey: action.classKey,
    currentLevelPath,
    abilityScores: derivedAbilityScores(state.abilityScores, state.abilityScoreIncreases),
    resolveClass: (classKey) =>
      resolveMulticlassClass(classKey, tableRules.abilityPrerequisite.minimum),
  });
  if (!result.ok) return state;
  const levelPath = [...currentLevelPath, action.classKey];
  return applyLevelFromPath(state, levelPath, tableRules);
}

function handleChangeLastLevelClass(state: Character, action: ActionOf<"CHANGE_LAST_LEVEL_CLASS">, tableRules: TableRules): Character {
  const currentLevelPath = effectiveLevelPath(state);
  if (currentLevelPath.length === 0) return state;
  const pathBefore = currentLevelPath.slice(0, -1);
  const result = evaluateMulticlassAction(tableRules, {
    targetClassKey: action.classKey,
    currentLevelPath: pathBefore,
    abilityScores: derivedAbilityScores(state.abilityScores, state.abilityScoreIncreases),
    resolveClass: (classKey) =>
      resolveMulticlassClass(classKey, tableRules.abilityPrerequisite.minimum),
  });
  if (!result.ok) return state;
  const levelPath = [...pathBefore, action.classKey];
  return applyLevelFromPath(state, levelPath, tableRules);
}

function handleRevertLastLevel(state: Character, tableRules: TableRules): Character {
  if (state.level <= 1) return state;
  const currentPath = effectiveLevelPath(state);
  const nextPath =
    currentPath.length > 1
      ? currentPath.slice(0, -1)
      : levelPathFromClassKeyAndLevel(state.classKey, state.level - 1);
  return applyLevelFromPath(state, nextPath, tableRules);
}

function handleSetSubclass(state: Character, action: ActionOf<"SET_SUBCLASS">): Character {
  const targetClassKey = action.classKey ?? state.classKey;
  if (!targetClassKey) return state;
  const targetClassLevel =
    resolvedClassLevels(effectiveLevelPath(state)).find((entry) => entry.classKey === targetClassKey)
      ?.classLevel ?? 0;
  if (targetClassLevel < 3) return state;
  const existingSubclassKey = state.subclassByClass[targetClassKey] ?? null;
  if (existingSubclassKey != null) {
    return state;
  }
  if (action.key == null) {
    const subclassByClass = { ...state.subclassByClass };
    delete subclassByClass[targetClassKey];
    if (targetClassKey === state.classKey) {
      return withMergedSkills(
        {
          ...state,
          ...clearSubclassState(),
          subclassByClass,
          subclassKey: null,
          classFeaturePoolRemaining: {},
        },
        { subclassSkillPicks: [] },
      );
    }
    return { ...state, subclassByClass };
  }
  const subclass = findSubclass(targetClassKey, action.key);
  if (!subclass) return state;
  const subclassByClass = { ...state.subclassByClass, [targetClassKey]: action.key };
  if (targetClassKey === state.classKey) {
    const nextState = {
      ...state,
      subclassByClass,
      classFeaturePoolRemaining: {},
      ...subclassStateForSelection(subclass, state.level, toolsBeforeSubclassGrants(state)),
    };
    return withValidLanguagePicks(
      withMergedSkills(withClampedSpellPicks(nextState), { subclassSkillPicks: nextState.subclassSkillPicks }),
    );
  }
  return { ...state, subclassByClass };
}

function handleSetSubclassSkillPick(state: Character, action: ActionOf<"SET_SUBCLASS_SKILL_PICK">): Character {
  const subclass = findSubclass(state.classKey, state.subclassKey);
  const count = subclassSkillProficiencyCount(subclass);
  if (!subclass || action.index < 0 || action.index >= count) return state;
  const takenSkills = takenSkillsForSubclassPicks(state, action.index);
  const subclassSkillPicks = applySubclassSkillPick(
    state.subclassSkillPicks.length === count ? state.subclassSkillPicks : initialSubclassSkillPicks(subclass),
    action.index,
    action.skill,
    takenSkills,
  );
  if (!subclassSkillPicks) return state;
  return withMergedSkills(state, { subclassSkillPicks });
}

function handleSetSubclassFeatureChoice(state: Character, action: ActionOf<"SET_SUBCLASS_FEATURE_CHOICE">): Character {
  const subclass = findSubclass(state.classKey, state.subclassKey);
  if (!subclass) return state;
  const options = subclassFeatureChoiceOptions(subclass, action.choiceKey);
  if (action.optionKey != null && !options.some((option) => option.key === action.optionKey)) return state;
  const subclassFeatureChoices = { ...state.subclassFeatureChoices };
  if (action.optionKey == null) {
    delete subclassFeatureChoices[action.choiceKey];
  } else {
    subclassFeatureChoices[action.choiceKey] = action.optionKey;
  }
  return withClampedClassFeatureUses({ ...state, subclassFeatureChoices });
}

function handleSetSubclassFeatureOptionPick(state: Character, action: ActionOf<"SET_SUBCLASS_FEATURE_OPTION_PICK">): Character {
  const subclass = findSubclass(state.classKey, state.subclassKey);
  if (!subclass || state.level < 3) return state;
  const count = subclassFeatureOptionPickCount(subclass, action.choiceKey, state.level);
  if (count < 1 || action.index < 0 || action.index >= count) return state;
  const current =
    state.subclassFeatureOptionPicks[action.choiceKey]?.length === count
      ? state.subclassFeatureOptionPicks[action.choiceKey]
      : Array.from({ length: count }, () => null);
  if (
    !isValidSubclassFeatureOptionPick(
      subclass,
      action.choiceKey,
      state.level,
      current,
      action.index,
      action.optionKey,
    )
  ) {
    return state;
  }
  const nextPicks = [...current];
  nextPicks[action.index] = action.optionKey;
  return {
    ...state,
    subclassFeatureOptionPicks: {
      ...state.subclassFeatureOptionPicks,
      [action.choiceKey]: nextPicks,
    },
  };
}

function handleSetSubclassToolPick(state: Character, action: ActionOf<"SET_SUBCLASS_TOOL_PICK">): Character {
  const subclass = findSubclass(state.classKey, state.subclassKey);
  if (!subclass || state.level < 3) return state;
  const grant = subclassToolGrants(subclass).find((entry) => entry.featureKey === action.featureKey);
  if (!grant) return state;
  const beforeSubclass = toolsBeforeSubclassGrants(state);
  const count = subclassToolChooseCount(grant, beforeSubclass);
  if (count <= 0 || action.index < 0 || action.index >= count) return state;
  const current =
    state.subclassToolPicks[action.featureKey]?.length === count
      ? state.subclassToolPicks[action.featureKey]
      : initialSubclassToolPicks(subclass, beforeSubclass)[action.featureKey] ??
        suggestedSubclassToolPicks(subclass, grant, count, beforeSubclass);
  const takenTools = [
    ...beforeSubclass,
    ...otherSubclassGrantToolPicks(state.subclassToolPicks, action.featureKey),
  ];
  const slotOptions = subclassToolPickOptionsForSlot(grant, action.index, beforeSubclass);
  const nextPicks = applyToolPick(current, action.index, action.tool, slotOptions, takenTools);
  if (!nextPicks) return state;
  const nextState = {
    ...state,
    subclassToolPicks: {
      ...state.subclassToolPicks,
      [action.featureKey]: nextPicks,
    },
  };
  return withMergedSkills(nextState, {});
}

function handleSetClassFeatureChoice(state: Character, action: ActionOf<"SET_CLASS_FEATURE_CHOICE">): Character {
  if (!state.classKey) return state;
  const classData = findByKey(CLASSES, state.classKey);
  if (!classData) return state;
  const validChoice =
    isValidInvocationCantripChoice(
      classData,
      state.level,
      state.classFeatureOptionPicks,
      state.cantripPicks,
      action.choiceKey,
      action.optionKey,
    ) ||
    isValidClassFeatureChoice(classData, state.classFeatureChoices, action.choiceKey, action.optionKey);
  if (!validChoice) {
    return state;
  }
  const classFeatureChoices = { ...state.classFeatureChoices };
  if (action.optionKey == null) {
    delete classFeatureChoices[action.choiceKey];
  } else {
    classFeatureChoices[action.choiceKey] = action.optionKey;
  }
  const nextChoices =
    classFeatureChoiceOptions(classData, action.choiceKey).length > 0
      ? classFeatureChoicesAfterParentChange(
          classData,
          action.choiceKey,
          action.optionKey ?? null,
          classFeatureChoices,
        )
      : classFeatureChoices;
  return withClampedSpellPicks({ ...state, classFeatureChoices: nextChoices });
}

function handleSetClassFeatureOptionPick(state: Character, action: ActionOf<"SET_CLASS_FEATURE_OPTION_PICK">): Character {
  if (!state.classKey) return state;
  const classData = findByKey(CLASSES, state.classKey);
  if (!classData) return state;
  const count = classFeatureOptionPickCount(classData, action.choiceKey, state.level);
  if (count < 1 || action.index < 0 || action.index >= count) return state;
  const current =
    state.classFeatureOptionPicks[action.choiceKey]?.length === count
      ? state.classFeatureOptionPicks[action.choiceKey]
      : Array.from({ length: count }, (_, index) => state.classFeatureOptionPicks[action.choiceKey]?.[index] ?? null);
  if (
    !isValidClassFeatureOptionPick(
      classData,
      action.choiceKey,
      state.level,
      current,
      action.index,
      action.optionKey,
    )
  ) {
    return state;
  }
  const previousPick = current[action.index];
  const nextPicks = [...current];
  nextPicks[action.index] = action.optionKey;
  let classFeatureSpellPicks = state.classFeatureSpellPicks;
  const hadTome = hasPactOfTheTomeSelected(state);
  const classFeatureChoices =
    action.choiceKey === ELDRITCH_INVOCATIONS_CHOICE_KEY && previousPick !== action.optionKey
      ? clearInvocationCantripChoicesAtIndex(classData, action.index, state.classFeatureChoices)
      : state.classFeatureChoices;
  const nextState = {
    ...state,
    classFeatureChoices,
    classFeatureOptionPicks: { ...state.classFeatureOptionPicks, [action.choiceKey]: nextPicks },
  };
  const hasTome = hasPactOfTheTomeSelected(nextState);
  if (hadTome && !hasTome) {
    classFeatureSpellPicks = { ...classFeatureSpellPicks };
    delete classFeatureSpellPicks[PACT_OF_THE_TOME_SPELL_PICKS_KEY];
  } else if (hasTome && !classFeatureSpellPicks[PACT_OF_THE_TOME_SPELL_PICKS_KEY]) {
    classFeatureSpellPicks = {
      ...classFeatureSpellPicks,
      [PACT_OF_THE_TOME_SPELL_PICKS_KEY]: initialPactOfTheTomeSpellPicks(),
    };
  }
  return withClampedSpellPicks({ ...nextState, classFeatureSpellPicks });
}

function handleSetClassFeatureSpellPick(state: Character, action: ActionOf<"SET_CLASS_FEATURE_SPELL_PICK">): Character {
  if (action.featureKey !== PACT_OF_THE_TOME_SPELL_PICKS_KEY) return state;
  if (!hasPactOfTheTomeSelected(state)) return state;
  const current = state.classFeatureSpellPicks[PACT_OF_THE_TOME_SPELL_PICKS_KEY] ?? initialPactOfTheTomeSpellPicks();
  const picks = action.kind === "cantrip" ? [...current.cantrips] : [...current.rituals];
  if (action.index < 0 || action.index >= picks.length) return state;
  picks[action.index] = action.spellKey;
  return withClampedSpellPicks({
    ...state,
    classFeatureSpellPicks: {
      ...state.classFeatureSpellPicks,
      [PACT_OF_THE_TOME_SPELL_PICKS_KEY]: {
        ...current,
        [action.kind === "cantrip" ? "cantrips" : "rituals"]: picks,
      },
    },
  });
}

function handleSetClassFeatureSkillPick(state: Character, action: ActionOf<"SET_CLASS_FEATURE_SKILL_PICK">): Character {
  if (state.level < 3 || !state.classKey) return state;
  const classData = findByKey(CLASSES, state.classKey);
  if (!classData) return state;
  const grant = classFeatureSkillGrants(classData, state.level).find(
    (entry) => entry.featureKey === action.featureKey,
  );
  if (!grant || action.index < 0 || action.index >= grant.count) return state;
  const current =
    state.classFeatureSkillPicks[action.featureKey]?.length === grant.count
      ? state.classFeatureSkillPicks[action.featureKey]
      : Array.from({ length: grant.count }, () => null);
  const takenSkills = takenSkillsForClassFeaturePicks(state, action.featureKey, action.index);
  const nextPicks = applySubclassSkillPick(current, action.index, action.skill, takenSkills);
  if (!nextPicks) return state;
  const classFeatureSkillPicks = { ...state.classFeatureSkillPicks, [action.featureKey]: nextPicks };
  return withMergedSkills(state, { classFeatureSkillPicks });
}

function handleSetClassToolPick(state: Character, action: ActionOf<"SET_CLASS_TOOL_PICK">): Character {
  const classData = classDataFor(state.classKey);
  const count = classToolSlotCount(classData);
  if (action.index < 0 || action.index >= count) return state;
  const takenTools = otherTakenToolsInSource(
    state.classToolPicks,
    action.index,
    allFeatProficiencyPickValues(state),
  );
  const classToolPicks = applyToolPick(
    state.classToolPicks.length === count ? state.classToolPicks : initialToolPicks(count),
    action.index,
    action.tool,
    classToolOptions(classData),
    takenTools,
  );
  if (!classToolPicks) return state;
  return withUpdatedSkills(state, { classToolPicks }, { extra: { classToolsTouched: true } });
}

function handleSetWeaponMasteryPick(state: Character, action: ActionOf<"SET_WEAPON_MASTERY_PICK">, tableRules: TableRules): Character {
  const levelPath = effectiveLevelPath(state);
  const classLevel =
    resolvedClassLevels(levelPath).find((entry) => entry.classKey === action.classKey)?.classLevel ?? 0;
  if (classLevel <= 0) return state;
  const contributions = collectClassFeatureContributions(action.classKey, classLevel);
  const classData = findByKey(CLASSES, action.classKey);
  const currentPicks = weaponMasteryPicksForClass(
    state.weaponMasteryPicksByClass,
    action.classKey,
    action.classKey === state.classKey ? state.weaponMasteryPicks : [],
  );
  const updatedPicks = applyWeaponMasteryPick(
    currentPicks,
    action.index,
    action.weaponKey,
    classData,
    contributions.weaponMasteryMeleeOnly,
    contributions.weaponMasteryCount,
    mergedWeaponProficiencyGrantsForCharacter(state, tableRules, levelPath),
  );
  if (!updatedPicks) return state;
  const picksByClass = { ...state.weaponMasteryPicksByClass, [action.classKey]: updatedPicks };
  return {
    ...state,
    ...withSyncedWeaponMasteryPicks(state, tableRules, levelPath, picksByClass),
  };
}

function handleSetExpertiseSkillPick(state: Character, action: ActionOf<"SET_EXPERTISE_SKILL_PICK">): Character {
  const contributions = collectClassFeatureContributions(state.classKey, state.level);
  if (contributions.expertiseCount <= 0) return state;
  const proficientSkills = proficientSkillsFor(state);
  const expertiseSkillPicks = applyExpertiseSkillPick(
    state.expertiseSkillPicks,
    action.index,
    action.skill,
    proficientSkills,
    takenExpertSkillsForExpertisePicks(state, action.index),
  );
  if (!expertiseSkillPicks) return state;
  return withMergedSkills(state, { expertiseSkillPicks });
}

function handleSetAbilityScore(state: Character, action: ActionOf<"SET_ABILITY_SCORE">): Character {
  return {
    ...state,
    abilityScoreMethod: state.abilityScoreMethod === "standardArray" ? "custom" : state.abilityScoreMethod,
    abilityScores: { ...state.abilityScores, [action.ability]: action.value },
  };
}

function handleSetAbilityScoreIncreases(state: Character, action: ActionOf<"SET_ABILITY_SCORE_INCREASES">): Character {
  const abilityScoreIncreases = sanitizeAbilityScoreIncreases(action.abilityScoreIncreases);
  if (!abilityScoreIncreases) return state;
  return { ...state, abilityScoreIncreases };
}

function handleSetAbilityScoreMethod(state: Character, action: ActionOf<"SET_ABILITY_SCORE_METHOD">): Character {
  return withAbilityScoreMethod({ ...state, abilityScoreMethod: action.method });
}

function handleSetClassSkillPick(state: Character, action: ActionOf<"SET_CLASS_SKILL_PICK">): Character {
  const skillChoice = findByKey(CLASSES, state.classKey)?.skillChoice;
  if (!skillChoice) return state;
  const classSkillPicks = applyClassSkillPick(
    state.classSkillPicks,
    action.index,
    action.skill,
    skillChoice.options,
    takenSkillsForClassPicks(state, action.index),
  );
  if (!classSkillPicks) return state;
  return withUpdatedSkills(state, { classSkillPicks });
}

function handleSetClassSkillPickByClass(state: Character, action: ActionOf<"SET_CLASS_SKILL_PICK_BY_CLASS">, tableRules: TableRules): Character {
  const levelPath = effectiveLevelPath(state);
  const grant = mergedClassSkillChoiceGrants(tableRules, levelPath, (classKey) =>
    findByKey(CLASSES, classKey),
  ).find((entry) => entry.classKey === action.classKey);
  if (!grant || grant.classKey === levelPath[0]) return state;

  const currentPicks = state.classSkillPicksByClass[action.classKey];
  const picks =
    currentPicks?.length === grant.count
      ? currentPicks
      : Array.from({ length: grant.count }, () => null);
  const nextPicks = applyClassSkillPick(
    picks,
    action.index,
    action.skill,
    grant.options,
    takenSkillsForMulticlassClassPicks(state, action.classKey, action.index),
  );
  if (!nextPicks) return state;

  const classSkillPicksByClass = { ...state.classSkillPicksByClass, [action.classKey]: nextPicks };
  return withMergedSkills(state, { classSkillPicksByClass });
}

export function reduceClassLevelActions(
  state: Character,
  action: CharacterAction,
  tableRules: TableRules,
): Character | undefined {
  switch (action.type) {
    case "SET_CLASS":
      return handleSetClass(state, action, tableRules);
    case "LEVEL_UP":
      return handleLevelUp(state, tableRules);
    case "LEVEL_UP_CLASS":
      return handleLevelUpClass(state, action, tableRules);
    case "CHANGE_LAST_LEVEL_CLASS":
      return handleChangeLastLevelClass(state, action, tableRules);
    case "REVERT_LAST_LEVEL":
      return handleRevertLastLevel(state, tableRules);
    case "SET_SUBCLASS":
      return handleSetSubclass(state, action);
    case "SET_SUBCLASS_SKILL_PICK":
      return handleSetSubclassSkillPick(state, action);
    case "SET_SUBCLASS_FEATURE_CHOICE":
      return handleSetSubclassFeatureChoice(state, action);
    case "SET_SUBCLASS_FEATURE_OPTION_PICK":
      return handleSetSubclassFeatureOptionPick(state, action);
    case "SET_SUBCLASS_TOOL_PICK":
      return handleSetSubclassToolPick(state, action);
    case "SET_CLASS_FEATURE_CHOICE":
      return handleSetClassFeatureChoice(state, action);
    case "SET_CLASS_FEATURE_OPTION_PICK":
      return handleSetClassFeatureOptionPick(state, action);
    case "SET_CLASS_FEATURE_SPELL_PICK":
      return handleSetClassFeatureSpellPick(state, action);
    case "SET_CLASS_FEATURE_SKILL_PICK":
      return handleSetClassFeatureSkillPick(state, action);
    case "SET_CLASS_TOOL_PICK":
      return handleSetClassToolPick(state, action);
    case "SET_WEAPON_MASTERY_PICK":
      return handleSetWeaponMasteryPick(state, action, tableRules);
    case "SET_EXPERTISE_SKILL_PICK":
      return handleSetExpertiseSkillPick(state, action);
    case "SET_ABILITY_SCORE":
      return handleSetAbilityScore(state, action);
    case "SET_ABILITY_SCORE_INCREASES":
      return handleSetAbilityScoreIncreases(state, action);
    case "SET_ABILITY_SCORE_METHOD":
      return handleSetAbilityScoreMethod(state, action);
    case "SET_CLASS_SKILL_PICK":
      return handleSetClassSkillPick(state, action);
    case "SET_CLASS_SKILL_PICK_BY_CLASS":
      return handleSetClassSkillPickByClass(state, action, tableRules);
    default:
      return undefined;
  }
}
