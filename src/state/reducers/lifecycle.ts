import { type Character, type CharacterAction, INITIAL_CHARACTER } from "../characterState";
import type { TableRules } from "../../domain/tableRules";
import type { ActionOf } from "./types";
import { pruneEnspelledSpellPicks } from "../../domain/enspelledVariants";
import { canAddLanguagePick, isValidLanguageKey } from "../../domain/languagePicks";
import { syncCharacterLevelAliases } from "../../domain/classLevels";
import type { LanguageId } from "../../data/types";

function handleLoadCharacter(action: ActionOf<"LOAD_CHARACTER">): Character {
  return syncCharacterLevelAliases({
    ...action.character,
    speciesCantripSwapAvailable: action.character.speciesCantripSwapAvailable ?? {},
    skillConflictNotice: null,
    enspelledSpellPicks: pruneEnspelledSpellPicks(
      action.character.enspelledSpellPicks ?? {},
      action.character.weapons,
      action.character.armor,
    ),
  });
}

function handleNewCharacter(): Character {
  return handleLoadCharacter({ type: "LOAD_CHARACTER", character: structuredClone(INITIAL_CHARACTER) });
}

function handleClearSkillConflictNotice(state: Character): Character {
  return state.skillConflictNotice == null ? state : { ...state, skillConflictNotice: null };
}

function handleSetName(state: Character, action: ActionOf<"SET_NAME">): Character {
  return { ...state, name: action.value };
}

function handleSetBackstory(state: Character, action: ActionOf<"SET_BACKSTORY">): Character {
  return { ...state, backstory: action.value };
}

function handleAddLanguagePick(state: Character, action: ActionOf<"ADD_LANGUAGE_PICK">): Character {
  if (!isValidLanguageKey(action.languageKey)) return state;
  if (!canAddLanguagePick(state, action.languageKey)) return state;
  return { ...state, languagePicks: [...state.languagePicks, action.languageKey] };
}

function handleRemoveLanguagePick(state: Character, action: ActionOf<"REMOVE_LANGUAGE_PICK">): Character {
  if (!state.languagePicks.includes(action.languageKey as LanguageId)) return state;
  return {
    ...state,
    languagePicks: state.languagePicks.filter((key) => key !== action.languageKey),
  };
}

function handleSetAlignment(state: Character, action: ActionOf<"SET_ALIGNMENT">): Character {
  return {
    ...state,
    alignmentKey: action.key,
    alignmentDescription: state.alignmentDescriptionTouched
      ? state.alignmentDescription
      : action.defaultDescription,
  };
}

function handleSetDeity(state: Character, action: ActionOf<"SET_DEITY">): Character {
  return { ...state, deityKey: action.key };
}

function handleSetAlignmentDescription(state: Character, action: ActionOf<"SET_ALIGNMENT_DESCRIPTION">): Character {
  return { ...state, alignmentDescription: action.value, alignmentDescriptionTouched: true };
}

function handleSetExperiencePoints(state: Character, action: ActionOf<"SET_EXPERIENCE_POINTS">): Character {
  if (!Number.isInteger(action.value) || action.value < 0) return state;
  return { ...state, experiencePoints: action.value };
}

function handleSetCurrency(state: Character, action: ActionOf<"SET_CURRENCY">): Character {
  const value = Number.isFinite(action.value) ? Math.max(0, Math.floor(action.value)) : 0;
  if (state.currency[action.denomination] === value) return state;
  return { ...state, currency: { ...state.currency, [action.denomination]: value } };
}

function handleAddInventoryItem(state: Character, action: ActionOf<"ADD_INVENTORY_ITEM">): Character {
  const name = action.name.trim();
  if (!name) return state;
  if (!Number.isFinite(action.weightLb) || action.weightLb < 0) return state;
  if (!Number.isFinite(action.cost.amount) || action.cost.amount < 0) return state;
  return {
    ...state,
    inventoryItems: [
      ...state.inventoryItems,
      { id: action.id, name, weightLb: action.weightLb, cost: action.cost },
    ],
  };
}

function handleRemoveInventoryItem(state: Character, action: ActionOf<"REMOVE_INVENTORY_ITEM">): Character {
  return { ...state, inventoryItems: state.inventoryItems.filter((item) => item.id !== action.id) };
}

export function reduceLifecycleActions(
  state: Character,
  action: CharacterAction,
  _tableRules: TableRules,
): Character | undefined {
  switch (action.type) {
    case "LOAD_CHARACTER":
      return handleLoadCharacter(action);
    case "NEW_CHARACTER":
      return handleNewCharacter();
    case "CLEAR_SKILL_CONFLICT_NOTICE":
      return handleClearSkillConflictNotice(state);
    case "SET_NAME":
      return handleSetName(state, action);
    case "SET_BACKSTORY":
      return handleSetBackstory(state, action);
    case "ADD_LANGUAGE_PICK":
      return handleAddLanguagePick(state, action);
    case "REMOVE_LANGUAGE_PICK":
      return handleRemoveLanguagePick(state, action);
    case "SET_ALIGNMENT":
      return handleSetAlignment(state, action);
    case "SET_DEITY":
      return handleSetDeity(state, action);
    case "SET_ALIGNMENT_DESCRIPTION":
      return handleSetAlignmentDescription(state, action);
    case "SET_EXPERIENCE_POINTS":
      return handleSetExperiencePoints(state, action);
    case "SET_CURRENCY":
      return handleSetCurrency(state, action);
    case "ADD_INVENTORY_ITEM":
      return handleAddInventoryItem(state, action);
    case "REMOVE_INVENTORY_ITEM":
      return handleRemoveInventoryItem(state, action);
    default:
      return undefined;
  }
}
