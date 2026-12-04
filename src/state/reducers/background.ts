import { allFeatProficiencyPickValues, backgroundDataFor, type Character, type CharacterAction, otherTakenToolsInSource, retainBackgroundToolPicksForBackground, retainClassToolPicksForClass, suggestedFeatKey, takenSkillsForBackgroundPicks, withUpdatedSkills, withValidLanguagePicks } from "../characterState";
import type { TableRules } from "../../domain/tableRules";
import type { ActionOf } from "./types";
import { isCustomBackground } from "../../domain/background";
import { initialFeatChoicesForFeat } from "../../domain/featEffects";
import { proficiencyBonusForLevel } from "../../domain/proficiency";
import { SKILLS } from "../../data/skills";
import { applyClassSkillPick } from "../../domain/skillPicks";
import { ALL_TOOL_OPTIONS, applyToolPick, backgroundToolOptions, backgroundToolSlotCount, initialToolPicks } from "../../domain/toolPicks";

function handleSetBackground(state: Character, action: ActionOf<"SET_BACKGROUND">): Character {
  const selectingCustom = isCustomBackground(action.key);
  const backgroundSkillPicks =
    selectingCustom && state.backgroundSkillPicks.length !== 2 ? [null, null] : state.backgroundSkillPicks;
  const nextBackground = {
    backgroundKey: action.key,
    backgroundSkillPicks,
    customBackgroundName: state.customBackgroundName,
  };
  const backgroundChanging = action.key !== state.backgroundKey;
  const stateForTools = backgroundChanging
    ? { ...state, ...nextBackground, backgroundToolsTouched: false }
    : { ...state, ...nextBackground };
  const backgroundToolPicks = retainBackgroundToolPicksForBackground(stateForTools, action.key);
  const classToolPicks = retainClassToolPicksForClass(
    { ...stateForTools, backgroundToolPicks },
    state.classKey,
  );
  const patch = {
    backgroundKey: action.key,
    backgroundSkillPicks,
    backgroundToolPicks,
    classToolPicks,
  };
  const toolExtra = backgroundChanging ? { backgroundToolsTouched: false } : {};
  if (state.featTouched) return withValidLanguagePicks(withUpdatedSkills(state, patch, { extra: toolExtra }));
  const featKey = suggestedFeatKey(nextBackground);
  if (state.featKey === featKey) return withValidLanguagePicks(withUpdatedSkills(state, patch, { extra: toolExtra }));
  const featChoices = initialFeatChoicesForFeat(featKey, proficiencyBonusForLevel(state.level));
  return withValidLanguagePicks(
    withUpdatedSkills(state, { ...patch, featChoices }, { extra: { featKey, featChoices, ...toolExtra } }),
  );
}

function handleSetCustomBackgroundName(state: Character, action: ActionOf<"SET_CUSTOM_BACKGROUND_NAME">): Character {
  return { ...state, customBackgroundName: action.value };
}

function handleSetBackgroundSkillPick(state: Character, action: ActionOf<"SET_BACKGROUND_SKILL_PICK">): Character {
  if (!isCustomBackground(state.backgroundKey)) return state;
  if (action.index < 0 || action.index >= 2) return state;
  const allSkillIds = SKILLS.map((skill) => skill.id);
  const backgroundSkillPicks = applyClassSkillPick(
    state.backgroundSkillPicks.length === 2 ? state.backgroundSkillPicks : [null, null],
    action.index,
    action.skill,
    allSkillIds,
    takenSkillsForBackgroundPicks(state, action.index),
  );
  if (!backgroundSkillPicks) return state;
  return withUpdatedSkills(state, { backgroundSkillPicks });
}

function handleSetBackgroundToolPick(state: Character, action: ActionOf<"SET_BACKGROUND_TOOL_PICK">): Character {
  const background = backgroundDataFor(state);
  const count = backgroundToolSlotCount(background);
  if (action.index < 0 || action.index >= count) return state;
  const takenTools = otherTakenToolsInSource(
    state.backgroundToolPicks,
    action.index,
    allFeatProficiencyPickValues(state),
  );
  const backgroundOptions = isCustomBackground(state.backgroundKey)
    ? ALL_TOOL_OPTIONS
    : backgroundToolOptions(background);
  const backgroundToolPicks = applyToolPick(
    state.backgroundToolPicks.length === count
      ? state.backgroundToolPicks
      : initialToolPicks(count),
    action.index,
    action.tool,
    backgroundOptions,
    takenTools,
  );
  if (!backgroundToolPicks) return state;
  return withUpdatedSkills(state, { backgroundToolPicks }, { extra: { backgroundToolsTouched: true } });
}

export function reduceBackgroundActions(
  state: Character,
  action: CharacterAction,
  _tableRules: TableRules,
): Character | undefined {
  switch (action.type) {
    case "SET_BACKGROUND":
      return handleSetBackground(state, action);
    case "SET_CUSTOM_BACKGROUND_NAME":
      return handleSetCustomBackgroundName(state, action);
    case "SET_BACKGROUND_SKILL_PICK":
      return handleSetBackgroundSkillPick(state, action);
    case "SET_BACKGROUND_TOOL_PICK":
      return handleSetBackgroundToolPick(state, action);
    default:
      return undefined;
  }
}
