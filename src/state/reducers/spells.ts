import { type Character, type CharacterAction, clampClassFeatureUses, clampSpellSlotRemaining, classFeaturePoolTrackersForState, classFeatureUseTrackersForState, derivedAbilityModifiers, filterPreparedToSpellbook, ownedSpellKeysForState, preparedConcentrationOptionsForState, preparedSpellOptions, preparedSpellOptionsForClass, spellbookBuckets, spellcastingSlotsMaxForState, spellPickLimits, subclassSpellbookPickOptionsForState } from "../characterState";
import type { TableRules } from "../../domain/tableRules";
import type { ActionOf } from "./types";
import { addCompactSpellPick, addUncappedCompactSpellPick, addUniqueCatalogSpellPick, allSpellbookKeys, cantripPickOptionsForClass, cantripPicksForClass, classFeatureChoicesForClass, classSpellListFor, filterOwnedSpellPickOptions, findSpellByKey, isMulticlassCharacter, removeCompactSpellPick, spellbookListKeys, spellbookPicksForClass, spellDurationToRounds, spellPickLimitsForClass, spellPicksForClass, subclassKeyForClass } from "../../domain/spellSelection";
import { CLASSES, findByKey } from "../../data";
import { findSubclass, subclassSpellbookPickCount } from "../../domain/subclasses";
import { effectiveSpellListClassKey } from "../../domain/spellcasting";
import { effectiveLevelPath, resolvedClassLevels } from "../../domain/classLevels";
import { pactMagicPoolFromClassLevels } from "../../domain/spellProgression";
import { effectiveSpellSlotCount, FONT_OF_MAGIC_FEATURE_KEY, fontOfMagicSlotCost } from "../../domain/classFeatures";

function handleAddCantripPick(state: Character, action: ActionOf<"ADD_CANTRIP_PICK">): Character {
  if (isMulticlassCharacter(state)) return state;
  const limits = spellPickLimits(state);
  const classData = findByKey(CLASSES, state.classKey);
  const subclass = findSubclass(state.classKey, state.subclassKey);
  const listClassKey = effectiveSpellListClassKey(classData, subclass, state.level);
  const list = classSpellListFor(state.classKey, listClassKey);
  const allowed = filterOwnedSpellPickOptions(
    list.cantrips,
    ownedSpellKeysForState(state),
    state.cantripPicks,
  );
  const cantripPicks = addCompactSpellPick(state.cantripPicks, action.spellKey, limits.cantripSlots, allowed);
  if (!cantripPicks) return state;
  return { ...state, cantripPicks };
}

function handleRemoveCantripPick(state: Character, action: ActionOf<"REMOVE_CANTRIP_PICK">): Character {
  if (isMulticlassCharacter(state)) return state;
  if (!state.cantripPicks.includes(action.spellKey)) return state;
  return { ...state, cantripPicks: removeCompactSpellPick(state.cantripPicks, action.spellKey) };
}

function handleAddSpellPick(state: Character, action: ActionOf<"ADD_SPELL_PICK">): Character {
  const limits = spellPickLimits(state);
  const spellPicks = addCompactSpellPick(
    state.spellPicks,
    action.spellKey,
    limits.spellSlots,
    preparedSpellOptions(state),
  );
  if (!spellPicks) return state;
  return { ...state, spellPicks };
}

function handleRemoveSpellPick(state: Character, action: ActionOf<"REMOVE_SPELL_PICK">): Character {
  if (!state.spellPicks.includes(action.spellKey)) return state;
  return { ...state, spellPicks: removeCompactSpellPick(state.spellPicks, action.spellKey) };
}

function handleAddAlwaysPreparedSpellPick(state: Character, action: ActionOf<"ADD_ALWAYS_PREPARED_SPELL_PICK">): Character {
  const alwaysPreparedSpellPicks = addUniqueCatalogSpellPick(
    state.alwaysPreparedSpellPicks,
    action.spellKey,
  );
  if (!alwaysPreparedSpellPicks) return state;
  return { ...state, alwaysPreparedSpellPicks };
}

function handleRemoveAlwaysPreparedSpellPick(state: Character, action: ActionOf<"REMOVE_ALWAYS_PREPARED_SPELL_PICK">): Character {
  if (!state.alwaysPreparedSpellPicks.includes(action.spellKey)) return state;
  return {
    ...state,
    alwaysPreparedSpellPicks: removeCompactSpellPick(state.alwaysPreparedSpellPicks, action.spellKey),
  };
}

function handleAddSpellbookPick(state: Character, action: ActionOf<"ADD_SPELLBOOK_PICK">): Character {
  const classData = findByKey(CLASSES, state.classKey);
  const subclass = findSubclass(state.classKey, state.subclassKey);
  const limits = spellPickLimits(state);
  if (
    state.spellbookExtraPicks.includes(action.spellKey) ||
    state.subclassSpellbookPicks.includes(action.spellKey)
  ) {
    return state;
  }
  const allowed = filterOwnedSpellPickOptions(
    spellbookListKeys(classData, state.level, subclass),
    ownedSpellKeysForState(state),
    [...state.spellbookPicks, ...state.spellbookExtraPicks, ...state.subclassSpellbookPicks],
  );
  const spellbookPicks = addCompactSpellPick(
    state.spellbookPicks,
    action.spellKey,
    limits.spellbookSlots,
    allowed,
  );
  if (!spellbookPicks) return state;
  return { ...state, spellbookPicks };
}

function handleRemoveSpellbookPick(state: Character, action: ActionOf<"REMOVE_SPELLBOOK_PICK">): Character {
  if (!state.spellbookPicks.includes(action.spellKey)) return state;
  const spellbookPicks = removeCompactSpellPick(state.spellbookPicks, action.spellKey);
  const spellPicks = filterPreparedToSpellbook({ ...state, spellbookPicks }, state.spellPicks);
  return { ...state, spellbookPicks, spellPicks };
}

function handleAddSpellbookExtraPick(state: Character, action: ActionOf<"ADD_SPELLBOOK_EXTRA_PICK">): Character {
  const classData = findByKey(CLASSES, state.classKey);
  const subclass = findSubclass(state.classKey, state.subclassKey);
  const allowed = filterOwnedSpellPickOptions(
    spellbookListKeys(classData, state.level, subclass),
    ownedSpellKeysForState(state),
    allSpellbookKeys(spellbookBuckets(state)),
  );
  const spellbookExtraPicks = addUncappedCompactSpellPick(
    state.spellbookExtraPicks,
    action.spellKey,
    allowed,
    spellbookBuckets(state),
  );
  if (!spellbookExtraPicks) return state;
  return { ...state, spellbookExtraPicks };
}

function handleRemoveSpellbookExtraPick(state: Character, action: ActionOf<"REMOVE_SPELLBOOK_EXTRA_PICK">): Character {
  if (!state.spellbookExtraPicks.includes(action.spellKey)) return state;
  const spellbookExtraPicks = removeCompactSpellPick(state.spellbookExtraPicks, action.spellKey);
  const spellPicks = filterPreparedToSpellbook({ ...state, spellbookExtraPicks }, state.spellPicks);
  return { ...state, spellbookExtraPicks, spellPicks };
}

function handleAddSubclassSpellbookPick(state: Character, action: ActionOf<"ADD_SUBCLASS_SPELLBOOK_PICK">): Character {
  const subclass = findSubclass(state.classKey, state.subclassKey);
  if (!subclass) return state;
  const maxCount = subclassSpellbookPickCount(subclass, state.level);
  const allowed = subclassSpellbookPickOptionsForState(state, subclass);
  if (state.spellbookPicks.includes(action.spellKey) || state.spellbookExtraPicks.includes(action.spellKey)) {
    return state;
  }
  const subclassSpellbookPicks = addCompactSpellPick(
    state.subclassSpellbookPicks,
    action.spellKey,
    maxCount,
    allowed,
  );
  if (!subclassSpellbookPicks) return state;
  return { ...state, subclassSpellbookPicks };
}

function handleRemoveSubclassSpellbookPick(state: Character, action: ActionOf<"REMOVE_SUBCLASS_SPELLBOOK_PICK">): Character {
  if (!state.subclassSpellbookPicks.includes(action.spellKey)) return state;
  const subclassSpellbookPicks = removeCompactSpellPick(state.subclassSpellbookPicks, action.spellKey);
  const spellPicks = filterPreparedToSpellbook({ ...state, subclassSpellbookPicks }, state.spellPicks);
  return { ...state, subclassSpellbookPicks, spellPicks };
}

function handleSetConcentrationSpell(state: Character, action: ActionOf<"SET_CONCENTRATION_SPELL">): Character {
  if (action.spellKey === state.concentrationSpellKey) return state;
  if (action.spellKey == null) {
    if (state.concentrationSpellKey == null) return state;
    return { ...state, concentrationSpellKey: null, concentrationRoundsRemaining: null };
  }
  if (!preparedConcentrationOptionsForState(state).includes(action.spellKey)) return state;
  return {
    ...state,
    concentrationSpellKey: action.spellKey,
    concentrationRoundsRemaining: null,
  };
}

function handleSetConcentrationRounds(state: Character, action: ActionOf<"SET_CONCENTRATION_ROUNDS">): Character {
  const spellKey = state.concentrationSpellKey;
  if (spellKey == null) return state;
  const spell = findSpellByKey(spellKey);
  if (!spell) return state;
  const max = spellDurationToRounds(spell.duration);
  if (max == null) return state;
  const value = Math.max(0, Math.min(max, Math.round(action.value)));
  if (value === max) {
    if (state.concentrationRoundsRemaining == null) return state;
    return { ...state, concentrationRoundsRemaining: null };
  }
  if (state.concentrationRoundsRemaining === value) return state;
  return { ...state, concentrationRoundsRemaining: value };
}

function handleSetSpellSlotRemaining(state: Character, action: ActionOf<"SET_SPELL_SLOT_REMAINING">): Character {
  const spellLevel = action.spellLevel;
  if (!Number.isInteger(spellLevel) || spellLevel < 1 || spellLevel > 9) return state;
  const max = spellcastingSlotsMaxForState(state)[spellLevel] ?? 0;
  if (max <= 0) return state;
  const value = clampSpellSlotRemaining(Math.round(action.value), max);
  if (value === max) {
    if (!(spellLevel in state.spellSlotRemaining)) return state;
    const { [spellLevel]: _removed, ...rest } = state.spellSlotRemaining;
    return { ...state, spellSlotRemaining: rest };
  }
  if (state.spellSlotRemaining[spellLevel] === value) return state;
  return { ...state, spellSlotRemaining: { ...state.spellSlotRemaining, [spellLevel]: value } };
}

function handleSetPactSlotRemaining(state: Character, action: ActionOf<"SET_PACT_SLOT_REMAINING">): Character {
  const classLevels = resolvedClassLevels(effectiveLevelPath(state));
  const pactMagic = pactMagicPoolFromClassLevels(classLevels, (classKey) => findByKey(CLASSES, classKey) ?? null);
  if (!pactMagic || pactMagic.slotLevel !== action.slotLevel) return state;
  const value = clampSpellSlotRemaining(Math.round(action.count), pactMagic.count);
  if (value === pactMagic.count) {
    if (state.pactSlotRemaining === null) return state;
    return { ...state, pactSlotRemaining: null };
  }
  if (
    state.pactSlotRemaining?.count === value &&
    state.pactSlotRemaining?.slotLevel === action.slotLevel
  ) {
    return state;
  }
  return { ...state, pactSlotRemaining: { count: value, slotLevel: action.slotLevel } };
}

function handleAddClassSpellPick(state: Character, action: ActionOf<"ADD_CLASS_SPELL_PICK">): Character {
  const classLevels = resolvedClassLevels(effectiveLevelPath(state));
  const entry = classLevels.find((level) => level.classKey === action.classKey);
  if (!entry) return state;
  const classData = findByKey(CLASSES, action.classKey);
  const subclassKey = subclassKeyForClass(state, action.classKey);
  const subclass = findSubclass(action.classKey, subclassKey);
  const limits = spellPickLimitsForClass(
    classData,
    derivedAbilityModifiers(state),
    entry.classLevel,
    classFeatureChoicesForClass(state, action.classKey),
    subclass,
  );
  const current = spellPicksForClass(state, action.classKey);
  const spellPicks = addCompactSpellPick(
    current,
    action.spellKey,
    limits.spellSlots,
    preparedSpellOptionsForClass(state, action.classKey, entry.classLevel),
  );
  if (!spellPicks) return state;
  return {
    ...state,
    spellPicksByClass: { ...state.spellPicksByClass, [action.classKey]: spellPicks },
  };
}

function handleRemoveClassSpellPick(state: Character, action: ActionOf<"REMOVE_CLASS_SPELL_PICK">): Character {
  const current = spellPicksForClass(state, action.classKey);
  if (!current.includes(action.spellKey)) return state;
  const spellPicks = removeCompactSpellPick(current, action.spellKey);
  return {
    ...state,
    spellPicksByClass: { ...state.spellPicksByClass, [action.classKey]: spellPicks },
  };
}

function handleAddClassCantripPick(state: Character, action: ActionOf<"ADD_CLASS_CANTRIP_PICK">): Character {
  const classLevels = resolvedClassLevels(effectiveLevelPath(state));
  const entry = classLevels.find((level) => level.classKey === action.classKey);
  if (!entry) return state;
  const classData = findByKey(CLASSES, action.classKey);
  const subclassKey = subclassKeyForClass(state, action.classKey);
  const subclass = findSubclass(action.classKey, subclassKey);
  const limits = spellPickLimitsForClass(
    classData,
    derivedAbilityModifiers(state),
    entry.classLevel,
    classFeatureChoicesForClass(state, action.classKey),
    subclass,
  );
  const current = cantripPicksForClass(state, action.classKey);
  const allowed = filterOwnedSpellPickOptions(
    cantripPickOptionsForClass(action.classKey, entry.classLevel, state),
    ownedSpellKeysForState(state),
    current,
  );
  const cantripPicks = addCompactSpellPick(current, action.spellKey, limits.cantripSlots, allowed);
  if (!cantripPicks) return state;
  return {
    ...state,
    cantripPicksByClass: { ...state.cantripPicksByClass, [action.classKey]: cantripPicks },
  };
}

function handleRemoveClassCantripPick(state: Character, action: ActionOf<"REMOVE_CLASS_CANTRIP_PICK">): Character {
  const current = cantripPicksForClass(state, action.classKey);
  if (!current.includes(action.spellKey)) return state;
  const cantripPicks = removeCompactSpellPick(current, action.spellKey);
  return {
    ...state,
    cantripPicksByClass: { ...state.cantripPicksByClass, [action.classKey]: cantripPicks },
  };
}

function handleAddClassSpellbookPick(state: Character, action: ActionOf<"ADD_CLASS_SPELLBOOK_PICK">): Character {
  const classLevels = resolvedClassLevels(effectiveLevelPath(state));
  const entry = classLevels.find((level) => level.classKey === action.classKey);
  if (!entry) return state;
  const classData = findByKey(CLASSES, action.classKey);
  const subclassKey = subclassKeyForClass(state, action.classKey);
  const subclass = findSubclass(action.classKey, subclassKey);
  const limits = spellPickLimitsForClass(
    classData,
    derivedAbilityModifiers(state),
    entry.classLevel,
    classFeatureChoicesForClass(state, action.classKey),
    subclass,
  );
  const current = spellbookPicksForClass(state, action.classKey);
  const allowed = filterOwnedSpellPickOptions(
    spellbookListKeys(classData, entry.classLevel, subclass),
    ownedSpellKeysForState(state),
    current,
  );
  const spellbookPicks = addCompactSpellPick(current, action.spellKey, limits.spellbookSlots, allowed);
  if (!spellbookPicks) return state;
  return {
    ...state,
    spellbookPicksByClass: { ...state.spellbookPicksByClass, [action.classKey]: spellbookPicks },
  };
}

function handleRemoveClassSpellbookPick(state: Character, action: ActionOf<"REMOVE_CLASS_SPELLBOOK_PICK">): Character {
  const current = spellbookPicksForClass(state, action.classKey);
  if (!current.includes(action.spellKey)) return state;
  const spellbookPicks = removeCompactSpellPick(current, action.spellKey);
  const spellPicks = removeCompactSpellPick(
    spellPicksForClass(state, action.classKey),
    action.spellKey,
  );
  return {
    ...state,
    spellbookPicksByClass: { ...state.spellbookPicksByClass, [action.classKey]: spellbookPicks },
    spellPicksByClass: { ...state.spellPicksByClass, [action.classKey]: spellPicks },
  };
}

function handleCreateSpellSlotFromSorcery(state: Character, action: ActionOf<"CREATE_SPELL_SLOT_FROM_SORCERY">): Character {
  const classData = findByKey(CLASSES, state.classKey);
  if (!classData || state.level < 2) return state;
  const spellLevel = action.spellLevel;
  if (!Number.isInteger(spellLevel) || spellLevel < 1 || spellLevel > 5) return state;
  const costRow = fontOfMagicSlotCost(spellLevel);
  if (!costRow || state.level < costRow.minSorcererLevel) return state;

  const tracker = classFeatureUseTrackersForState(state, "spells").find(
    (entry) => entry.featureKey === FONT_OF_MAGIC_FEATURE_KEY,
  );
  if (!tracker) return state;

  const currentSp = state.classFeatureUses[FONT_OF_MAGIC_FEATURE_KEY] ?? tracker.maxUses;
  if (currentSp < costRow.sorceryPointCost) return state;

  const newSp = currentSp - costRow.sorceryPointCost;
  const classFeatureUses = { ...state.classFeatureUses };
  if (newSp === tracker.maxUses) {
    delete classFeatureUses[FONT_OF_MAGIC_FEATURE_KEY];
  } else {
    classFeatureUses[FONT_OF_MAGIC_FEATURE_KEY] = newSp;
  }

  const createdSpellSlots = {
    ...state.createdSpellSlots,
    [spellLevel]: (state.createdSpellSlots[spellLevel] ?? 0) + 1,
  };
  const oldMax = effectiveSpellSlotCount(classData, state.level, spellLevel, state.createdSpellSlots);
  const newMax = effectiveSpellSlotCount(classData, state.level, spellLevel, createdSpellSlots);
  const oldRemaining = state.spellSlotRemaining[spellLevel] ?? oldMax;
  const newRemaining = oldRemaining + 1;
  const spellSlotRemaining = { ...state.spellSlotRemaining };
  if (newRemaining >= newMax) {
    delete spellSlotRemaining[spellLevel];
  } else {
    spellSlotRemaining[spellLevel] = newRemaining;
  }

  return { ...state, classFeatureUses, createdSpellSlots, spellSlotRemaining };
}

function handleConvertSpellSlotToSorcery(state: Character, action: ActionOf<"CONVERT_SPELL_SLOT_TO_SORCERY">): Character {
  const classData = findByKey(CLASSES, state.classKey);
  if (!classData || state.level < 2) return state;
  const spellLevel = action.spellLevel;
  if (!Number.isInteger(spellLevel) || spellLevel < 1 || spellLevel > 9) return state;
  const maxSlots = effectiveSpellSlotCount(classData, state.level, spellLevel, state.createdSpellSlots);
  if (maxSlots <= 0) return state;

  const tracker = classFeatureUseTrackersForState(state, "spells").find(
    (entry) => entry.featureKey === FONT_OF_MAGIC_FEATURE_KEY,
  );
  if (!tracker) return state;

  const currentSp = state.classFeatureUses[FONT_OF_MAGIC_FEATURE_KEY] ?? tracker.maxUses;
  if (currentSp >= tracker.maxUses) return state;

  const remaining = state.spellSlotRemaining[spellLevel] ?? maxSlots;
  if (remaining <= 0) return state;

  const newSp = Math.min(tracker.maxUses, currentSp + spellLevel);
  const classFeatureUses = { ...state.classFeatureUses };
  if (newSp === tracker.maxUses) {
    delete classFeatureUses[FONT_OF_MAGIC_FEATURE_KEY];
  } else {
    classFeatureUses[FONT_OF_MAGIC_FEATURE_KEY] = newSp;
  }

  const newRemaining = remaining - 1;
  const spellSlotRemaining = { ...state.spellSlotRemaining };
  if (newRemaining >= maxSlots) {
    delete spellSlotRemaining[spellLevel];
  } else {
    spellSlotRemaining[spellLevel] = newRemaining;
  }

  return { ...state, classFeatureUses, spellSlotRemaining };
}

function handleSetClassFeatureUses(state: Character, action: ActionOf<"SET_CLASS_FEATURE_USES">): Character {
  const classData = findByKey(CLASSES, state.classKey);
  if (!classData) return state;
  const trackers = classFeatureUseTrackersForState(state);
  const tracker = trackers.find((entry) => entry.featureKey === action.featureKey);
  if (!tracker) return state;
  const value = clampClassFeatureUses(Math.round(action.value), tracker.maxUses);
  if (value === tracker.maxUses) {
    if (!(action.featureKey in state.classFeatureUses)) return state;
    const { [action.featureKey]: _removed, ...rest } = state.classFeatureUses;
    return { ...state, classFeatureUses: rest };
  }
  if (state.classFeatureUses[action.featureKey] === value) return state;
  return {
    ...state,
    classFeatureUses: { ...state.classFeatureUses, [action.featureKey]: value },
  };
}

function handleSetClassFeaturePoolRemaining(state: Character, action: ActionOf<"SET_CLASS_FEATURE_POOL_REMAINING">): Character {
  const trackers = classFeaturePoolTrackersForState(state);
  const tracker = trackers.find((entry) => entry.featureKey === action.featureKey);
  if (!tracker) return state;
  const value = clampClassFeatureUses(Math.round(action.value), tracker.maxHp);
  if (value === 0) {
    if (!(action.featureKey in state.classFeaturePoolRemaining)) return state;
    const { [action.featureKey]: _removed, ...rest } = state.classFeaturePoolRemaining;
    return { ...state, classFeaturePoolRemaining: rest };
  }
  if (state.classFeaturePoolRemaining[action.featureKey] === value) return state;
  return {
    ...state,
    classFeaturePoolRemaining: {
      ...state.classFeaturePoolRemaining,
      [action.featureKey]: value,
    },
  };
}

export function reduceSpellActions(
  state: Character,
  action: CharacterAction,
  _tableRules: TableRules,
): Character | undefined {
  switch (action.type) {
    case "ADD_CANTRIP_PICK":
      return handleAddCantripPick(state, action);
    case "REMOVE_CANTRIP_PICK":
      return handleRemoveCantripPick(state, action);
    case "ADD_SPELL_PICK":
      return handleAddSpellPick(state, action);
    case "REMOVE_SPELL_PICK":
      return handleRemoveSpellPick(state, action);
    case "ADD_ALWAYS_PREPARED_SPELL_PICK":
      return handleAddAlwaysPreparedSpellPick(state, action);
    case "REMOVE_ALWAYS_PREPARED_SPELL_PICK":
      return handleRemoveAlwaysPreparedSpellPick(state, action);
    case "ADD_SPELLBOOK_PICK":
      return handleAddSpellbookPick(state, action);
    case "REMOVE_SPELLBOOK_PICK":
      return handleRemoveSpellbookPick(state, action);
    case "ADD_SPELLBOOK_EXTRA_PICK":
      return handleAddSpellbookExtraPick(state, action);
    case "REMOVE_SPELLBOOK_EXTRA_PICK":
      return handleRemoveSpellbookExtraPick(state, action);
    case "ADD_SUBCLASS_SPELLBOOK_PICK":
      return handleAddSubclassSpellbookPick(state, action);
    case "REMOVE_SUBCLASS_SPELLBOOK_PICK":
      return handleRemoveSubclassSpellbookPick(state, action);
    case "SET_CONCENTRATION_SPELL":
      return handleSetConcentrationSpell(state, action);
    case "SET_CONCENTRATION_ROUNDS":
      return handleSetConcentrationRounds(state, action);
    case "SET_SPELL_SLOT_REMAINING":
      return handleSetSpellSlotRemaining(state, action);
    case "SET_PACT_SLOT_REMAINING":
      return handleSetPactSlotRemaining(state, action);
    case "ADD_CLASS_SPELL_PICK":
      return handleAddClassSpellPick(state, action);
    case "REMOVE_CLASS_SPELL_PICK":
      return handleRemoveClassSpellPick(state, action);
    case "ADD_CLASS_CANTRIP_PICK":
      return handleAddClassCantripPick(state, action);
    case "REMOVE_CLASS_CANTRIP_PICK":
      return handleRemoveClassCantripPick(state, action);
    case "ADD_CLASS_SPELLBOOK_PICK":
      return handleAddClassSpellbookPick(state, action);
    case "REMOVE_CLASS_SPELLBOOK_PICK":
      return handleRemoveClassSpellbookPick(state, action);
    case "CREATE_SPELL_SLOT_FROM_SORCERY":
      return handleCreateSpellSlotFromSorcery(state, action);
    case "CONVERT_SPELL_SLOT_TO_SORCERY":
      return handleConvertSpellSlotToSorcery(state, action);
    case "SET_CLASS_FEATURE_USES":
      return handleSetClassFeatureUses(state, action);
    case "SET_CLASS_FEATURE_POOL_REMAINING":
      return handleSetClassFeaturePoolRemaining(state, action);
    default:
      return undefined;
  }
}
