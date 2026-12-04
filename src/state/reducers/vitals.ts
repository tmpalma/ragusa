import { baseMaxHitPoints, type Character, type CharacterAction, clampCurrentHitDice, clampCurrentHitPoints, hitDiceMaxForState, maxHitDice, maxHitPoints, withDeathSavesClearedWhenHealed } from "../characterState";
import type { TableRules } from "../../domain/tableRules";
import type { ActionOf } from "./types";
import { applyDamageToCharacter, applyTemporaryHitPointsGrant, clampTemporaryHitPointsRemaining, clearTemporaryHitPoints } from "../../domain/temporaryHitPoints";
import { exitWildShapeIfUnconscious } from "../../domain/wildShape";
import { clampDeathSave } from "../../domain/deathSaves";
import { addCondition, removeCondition, setConditionRounds, setExhaustionLevel } from "../../domain/conditions";
import { applyHitPointMaxBonus, clearHitPointMaxBonus } from "../../domain/hitPointMaxBonus";
import { applyRest } from "../../domain/rest";

function handleSetCurrentHitPoints(state: Character, action: ActionOf<"SET_CURRENT_HIT_POINTS">): Character {
  const max = maxHitPoints(state);
  if (max == null) return state;
  const current = state.currentHitPoints ?? max;
  const value = clampCurrentHitPoints(Math.round(action.value), max);
  if (value < current) {
    const result = applyDamageToCharacter({
      maxHitPoints: max,
      currentHitPoints: state.currentHitPoints,
      temporaryHitPointsMax: state.temporaryHitPointsMax,
      temporaryHitPointsRemaining: state.temporaryHitPointsRemaining,
      damage: current - value,
    });
    return exitWildShapeIfUnconscious(
      withDeathSavesClearedWhenHealed(
        {
          ...state,
          currentHitPoints: result.currentHitPoints,
          temporaryHitPointsMax: result.temporaryHitPointsMax,
          temporaryHitPointsRemaining: result.temporaryHitPointsRemaining,
        },
        result.currentHitPoints,
        max,
      ),
      result.currentHitPoints,
      max,
    );
  }
  const nextHp = value === max ? null : value;
  return exitWildShapeIfUnconscious(
    withDeathSavesClearedWhenHealed({ ...state, currentHitPoints: nextHp }, nextHp, max),
    nextHp,
    max,
  );
}

function handleSetDeathSaves(state: Character, action: ActionOf<"SET_DEATH_SAVES">): Character {
  const successes =
    action.successes != null ? clampDeathSave(action.successes) : state.deathSaveSuccesses;
  const failures =
    action.failures != null ? clampDeathSave(action.failures) : state.deathSaveFailures;
  if (successes === state.deathSaveSuccesses && failures === state.deathSaveFailures) {
    return state;
  }
  return { ...state, deathSaveSuccesses: successes, deathSaveFailures: failures };
}

function handleAddCondition(state: Character, action: ActionOf<"ADD_CONDITION">): Character {
  const next = addCondition(state, action.conditionKey);
  return next ? { ...state, ...next } : state;
}

function handleRemoveCondition(state: Character, action: ActionOf<"REMOVE_CONDITION">): Character {
  const next = removeCondition(state, action.conditionKey);
  return next ? { ...state, ...next } : state;
}

function handleSetConditionRounds(state: Character, action: ActionOf<"SET_CONDITION_ROUNDS">): Character {
  const next = setConditionRounds(state, action.conditionKey, action.value);
  return next ? { ...state, ...next } : state;
}

function handleSetExhaustionLevel(state: Character, action: ActionOf<"SET_EXHAUSTION_LEVEL">): Character {
  const next = setExhaustionLevel(state, action.value);
  return next ? { ...state, ...next } : state;
}

function handleSetHeroicInspiration(state: Character, action: ActionOf<"SET_HEROIC_INSPIRATION">): Character {
  const value = Math.max(0, Math.min(1, Math.round(action.value)));
  if (value === state.heroicInspiration) return state;
  return { ...state, heroicInspiration: value };
}

function handleApplyDamage(state: Character, action: ActionOf<"APPLY_DAMAGE">): Character {
  const max = maxHitPoints(state);
  if (max == null) return state;
  const damage = Math.max(0, Math.floor(action.amount));
  if (damage <= 0) return state;
  const result = applyDamageToCharacter({
    maxHitPoints: max,
    currentHitPoints: state.currentHitPoints,
    temporaryHitPointsMax: state.temporaryHitPointsMax,
    temporaryHitPointsRemaining: state.temporaryHitPointsRemaining,
    damage,
  });
  const nextHp = result.currentHitPoints;
  return exitWildShapeIfUnconscious(
    {
      ...state,
      currentHitPoints: nextHp,
      temporaryHitPointsMax: result.temporaryHitPointsMax,
      temporaryHitPointsRemaining: result.temporaryHitPointsRemaining,
    },
    nextHp,
    max,
  );
}

function handleSetTemporaryHitPoints(state: Character, action: ActionOf<"SET_TEMPORARY_HIT_POINTS">): Character {
  if (action.max == null) {
    return { ...state, ...clearTemporaryHitPoints() };
  }
  const max = Math.floor(action.max);
  if (max <= 0) {
    return { ...state, ...clearTemporaryHitPoints() };
  }
  const remainingRaw = action.remaining ?? max;
  const remaining = clampTemporaryHitPointsRemaining(max, remainingRaw);
  if (remaining <= 0) {
    return { ...state, ...clearTemporaryHitPoints() };
  }
  return {
    ...state,
    temporaryHitPointsMax: max,
    temporaryHitPointsRemaining: remaining,
  };
}

function handleApplyTemporaryHitPointsGrant(state: Character, action: ActionOf<"APPLY_TEMPORARY_HIT_POINTS_GRANT">): Character {
  const tempHp = applyTemporaryHitPointsGrant(
    {
      temporaryHitPointsMax: state.temporaryHitPointsMax,
      temporaryHitPointsRemaining: state.temporaryHitPointsRemaining,
    },
    action.amount,
  );
  return {
    ...state,
    temporaryHitPointsMax: tempHp.temporaryHitPointsMax,
    temporaryHitPointsRemaining: tempHp.temporaryHitPointsRemaining,
  };
}

function handleApplyHitPointMaxBonus(state: Character, action: ActionOf<"APPLY_HIT_POINT_MAX_BONUS">): Character {
  const base = baseMaxHitPoints(state);
  if (base == null) return state;
  const result = applyHitPointMaxBonus({
    baseMaxHitPoints: base,
    currentBonus: state.hitPointMaxBonus,
    newBonus: action.amount,
    currentHitPoints: state.currentHitPoints,
  });
  if (
    result.hitPointMaxBonus === state.hitPointMaxBonus &&
    result.currentHitPoints === state.currentHitPoints
  ) {
    return state;
  }
  return withDeathSavesClearedWhenHealed(
    {
      ...state,
      hitPointMaxBonus: result.hitPointMaxBonus,
      currentHitPoints: result.currentHitPoints,
    },
    result.currentHitPoints,
    base + result.hitPointMaxBonus,
  );
}

function handleClearHitPointMaxBonus(state: Character): Character {
  const base = baseMaxHitPoints(state);
  if (base == null || state.hitPointMaxBonus <= 0) return state;
  const result = clearHitPointMaxBonus({
    baseMaxHitPoints: base,
    currentBonus: state.hitPointMaxBonus,
    currentHitPoints: state.currentHitPoints,
  });
  return withDeathSavesClearedWhenHealed(
    {
      ...state,
      hitPointMaxBonus: result.hitPointMaxBonus,
      currentHitPoints: result.currentHitPoints,
    },
    result.currentHitPoints,
    base,
  );
}

function handleSetCurrentHitDice(state: Character, action: ActionOf<"SET_CURRENT_HIT_DICE">): Character {
  const max = maxHitDice(state);
  if (max == null) return state;
  const value = clampCurrentHitDice(Math.round(action.value), max);
  const next: Character = { ...state, currentHitDice: value === max ? null : value };
  const maxByDie = hitDiceMaxForState(state);
  const dice = Object.keys(maxByDie).map(Number);
  if (dice.length === 1) {
    const die = dice[0];
    next.hitDiceRemaining = { ...state.hitDiceRemaining, [die]: value === max ? null : value };
  }
  return next;
}

function handleSetHitDiceRemaining(state: Character, action: ActionOf<"SET_HIT_DICE_REMAINING">): Character {
  const maxByDie = hitDiceMaxForState(state);
  const max = maxByDie[action.die];
  if (max == null) return state;
  const value = clampCurrentHitDice(Math.round(action.value), max);
  const hitDiceRemaining = {
    ...state.hitDiceRemaining,
    [action.die]: value === max ? null : value,
  };
  const next: Character = { ...state, hitDiceRemaining };
  const dice = Object.keys(maxByDie).map(Number);
  if (dice.length === 1 && dice[0] === action.die) {
    next.currentHitDice = value === max ? null : value;
  }
  return next;
}

function handleApplyRest(state: Character, action: ActionOf<"APPLY_REST">): Character {
  return applyRest(state, action.kind);
}

export function reduceVitalsActions(
  state: Character,
  action: CharacterAction,
  _tableRules: TableRules,
): Character | undefined {
  switch (action.type) {
    case "SET_CURRENT_HIT_POINTS":
      return handleSetCurrentHitPoints(state, action);
    case "SET_DEATH_SAVES":
      return handleSetDeathSaves(state, action);
    case "ADD_CONDITION":
      return handleAddCondition(state, action);
    case "REMOVE_CONDITION":
      return handleRemoveCondition(state, action);
    case "SET_CONDITION_ROUNDS":
      return handleSetConditionRounds(state, action);
    case "SET_EXHAUSTION_LEVEL":
      return handleSetExhaustionLevel(state, action);
    case "SET_HEROIC_INSPIRATION":
      return handleSetHeroicInspiration(state, action);
    case "APPLY_DAMAGE":
      return handleApplyDamage(state, action);
    case "SET_TEMPORARY_HIT_POINTS":
      return handleSetTemporaryHitPoints(state, action);
    case "APPLY_TEMPORARY_HIT_POINTS_GRANT":
      return handleApplyTemporaryHitPointsGrant(state, action);
    case "APPLY_HIT_POINT_MAX_BONUS":
      return handleApplyHitPointMaxBonus(state, action);
    case "CLEAR_HIT_POINT_MAX_BONUS":
      return handleClearHitPointMaxBonus(state);
    case "SET_CURRENT_HIT_DICE":
      return handleSetCurrentHitDice(state, action);
    case "SET_HIT_DICE_REMAINING":
      return handleSetHitDiceRemaining(state, action);
    case "APPLY_REST":
      return handleApplyRest(state, action);
    default:
      return undefined;
  }
}
