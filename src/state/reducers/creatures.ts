import { activeFeatKeysFromCharacter, type Character, type CharacterAction, classFeatureUseTrackersForState, mapTrackedCreature } from "../characterState";
import type { TableRules } from "../../domain/tableRules";
import type { ActionOf } from "./types";
import { canEnterWildShape, enterWildShapeState, WILD_SHAPE_FEATURE_KEY, WILD_SHAPE_KNOWN_FORM_COUNT, wildShapeEligibleBeasts } from "../../domain/wildShape";
import { CLASSES, findByKey, SPECIES } from "../../data";
import { canAddArtificerCreatedItem, canAddArtificerPlan } from "../../domain/artificerPlans";
import { buildCreatureSourceContext, companionSummonRequirementsMet, resolveTrackedCreatureStatBlock, trackedCreatureRegistry, updateTrackedCreatureHp } from "../../domain/trackedCreatures";
import { clampTemporaryHitPointsRemaining } from "../../domain/temporaryHitPoints";
import { computeDerivedStats } from "../../domain/deriveCharacter";
import { applyCompanionSummonPaymentRefund, buildCastSpellAvailabilityInputFromCharacter } from "../../domain/castSpell";
import { featChoicesResolverForCharacter } from "../../domain/featSlots";

function handleAddWildShapeKnownForm(state: Character, action: ActionOf<"ADD_WILD_SHAPE_KNOWN_FORM">): Character {
  if (state.classKey !== "druid" || state.level < 2) return state;
  if (state.wildShapeKnownForms.length >= WILD_SHAPE_KNOWN_FORM_COUNT) return state;
  if (state.wildShapeKnownForms.includes(action.formKey)) return state;
  const eligibleKeys = new Set(
    wildShapeEligibleBeasts(state.level, state.subclassKey).map((beast) => beast.key),
  );
  if (!eligibleKeys.has(action.formKey)) return state;
  return { ...state, wildShapeKnownForms: [...state.wildShapeKnownForms, action.formKey] };
}

function handleRemoveWildShapeKnownForm(state: Character, action: ActionOf<"REMOVE_WILD_SHAPE_KNOWN_FORM">): Character {
  if (state.classKey !== "druid" || state.level < 2) return state;
  if (!state.wildShapeKnownForms.includes(action.formKey)) return state;
  const wildShapeKnownForms = state.wildShapeKnownForms.filter((key) => key !== action.formKey);
  const wildShapeActiveFormKey =
    state.wildShapeActiveFormKey === action.formKey ? null : state.wildShapeActiveFormKey;
  return { ...state, wildShapeKnownForms, wildShapeActiveFormKey };
}

function handleEnterWildShape(state: Character, action: ActionOf<"ENTER_WILD_SHAPE">): Character {
  if (state.wildShapeActiveFormKey != null) return state;
  const classData = findByKey(CLASSES, state.classKey);
  if (!classData) return state;
  const trackers = classFeatureUseTrackersForState(state);
  const tracker = trackers.find((entry) => entry.featureKey === WILD_SHAPE_FEATURE_KEY);
  if (!tracker) return state;
  if (!canEnterWildShape(state, action.formKey, tracker.maxUses)) return state;
  return { ...state, ...enterWildShapeState(state, action.formKey, tracker.maxUses) };
}

function handleExitWildShape(state: Character): Character {
  if (state.wildShapeActiveFormKey == null) return state;
  return { ...state, wildShapeActiveFormKey: null };
}

function handleAddArtificerPlan(state: Character, action: ActionOf<"ADD_ARTIFICER_PLAN">): Character {
  if (state.classKey !== "artificer" || state.level < 2) return state;
  if (!canAddArtificerPlan(state.artificerPlanKeys, action.planKey, state.level)) return state;
  return { ...state, artificerPlanKeys: [...state.artificerPlanKeys, action.planKey] };
}

function handleRemoveArtificerPlan(state: Character, action: ActionOf<"REMOVE_ARTIFICER_PLAN">): Character {
  if (state.classKey !== "artificer" || state.level < 2) return state;
  if (!state.artificerPlanKeys.includes(action.planKey)) return state;
  const artificerPlanKeys = state.artificerPlanKeys.filter((key) => key !== action.planKey);
  const artificerCreatedItemKeys = state.artificerCreatedItemKeys.filter((key) => key !== action.planKey);
  return { ...state, artificerPlanKeys, artificerCreatedItemKeys };
}

function handleAddArtificerCreatedItem(state: Character, action: ActionOf<"ADD_ARTIFICER_CREATED_ITEM">): Character {
  if (state.classKey !== "artificer" || state.level < 2) return state;
  if (!canAddArtificerCreatedItem(state.artificerPlanKeys, state.artificerCreatedItemKeys, action.planKey, state.level)) {
    return state;
  }
  return { ...state, artificerCreatedItemKeys: [...state.artificerCreatedItemKeys, action.planKey] };
}

function handleRemoveArtificerCreatedItem(state: Character, action: ActionOf<"REMOVE_ARTIFICER_CREATED_ITEM">): Character {
  if (state.classKey !== "artificer" || state.level < 2) return state;
  if (!state.artificerCreatedItemKeys.includes(action.planKey)) return state;
  return {
    ...state,
    artificerCreatedItemKeys: state.artificerCreatedItemKeys.filter((key) => key !== action.planKey),
  };
}

function handleSetTrackedCreatureForm(state: Character, action: ActionOf<"SET_TRACKED_CREATURE_FORM">): Character {
  return mapTrackedCreature(state, action.id, (instance) =>
    instance.formKey === action.formKey ? instance : { ...instance, formKey: action.formKey },
  );
}

function handleSetTrackedCreatureSpiritType(state: Character, action: ActionOf<"SET_TRACKED_CREATURE_SPIRIT_TYPE">): Character {
  return mapTrackedCreature(state, action.id, (instance) =>
    instance.spiritType === action.spiritType ? instance : { ...instance, spiritType: action.spiritType },
  );
}

function handleSetTrackedCreatureCastSlotLevel(state: Character, action: ActionOf<"SET_TRACKED_CREATURE_CAST_SLOT_LEVEL">): Character {
  const level = Math.max(1, Math.floor(action.castSlotLevel));
  return mapTrackedCreature(state, action.id, (instance) =>
    instance.castSlotLevel === level ? instance : { ...instance, castSlotLevel: level },
  );
}

function handleSetTrackedCreatureCurrentHp(state: Character, action: ActionOf<"SET_TRACKED_CREATURE_CURRENT_HP">): Character {
  return mapTrackedCreature(state, action.id, (instance) => {
    const block = resolveTrackedCreatureStatBlock(state, instance);
    if (!block) return instance;
    return updateTrackedCreatureHp(instance, block.maxHitPoints, Math.floor(action.value));
  });
}

function handleSetTrackedCreatureTempHp(state: Character, action: ActionOf<"SET_TRACKED_CREATURE_TEMP_HP">): Character {
  if (action.max == null) {
    return mapTrackedCreature(state, action.id, (instance) =>
      instance.temporaryHitPointsMax == null && instance.temporaryHitPointsRemaining == null
        ? instance
        : { ...instance, temporaryHitPointsMax: null, temporaryHitPointsRemaining: null },
    );
  }
  const max = Math.floor(action.max);
  if (max <= 0) {
    return mapTrackedCreature(state, action.id, (instance) =>
      instance.temporaryHitPointsMax == null && instance.temporaryHitPointsRemaining == null
        ? instance
        : { ...instance, temporaryHitPointsMax: null, temporaryHitPointsRemaining: null },
    );
  }
  const remaining = clampTemporaryHitPointsRemaining(max, action.remaining ?? max);
  if (remaining <= 0) {
    return mapTrackedCreature(state, action.id, (instance) =>
      instance.temporaryHitPointsMax == null && instance.temporaryHitPointsRemaining == null
        ? instance
        : { ...instance, temporaryHitPointsMax: null, temporaryHitPointsRemaining: null },
    );
  }
  return mapTrackedCreature(state, action.id, (instance) => ({
    ...instance,
    temporaryHitPointsMax: max,
    temporaryHitPointsRemaining: remaining,
  }));
}

function handleSetTrackedCreatureFeatureUse(state: Character, action: ActionOf<"SET_TRACKED_CREATURE_FEATURE_USE">): Character {
  const value = Math.max(0, Math.floor(action.value));
  return mapTrackedCreature(state, action.id, (instance) => {
    if ((instance.featureUses[action.useKey] ?? value) === value) return instance;
    return { ...instance, featureUses: { ...instance.featureUses, [action.useKey]: value } };
  });
}

function handleDismissTrackedCreature(state: Character, action: ActionOf<"DISMISS_TRACKED_CREATURE">): Character {
  return mapTrackedCreature(state, action.id, (instance) =>
    instance.dismissed ? instance : { ...instance, dismissed: true },
  );
}

function handleRecallTrackedCreature(state: Character, action: ActionOf<"RECALL_TRACKED_CREATURE">): Character {
  return mapTrackedCreature(state, action.id, (instance) =>
    instance.dismissed ? { ...instance, dismissed: false } : instance,
  );
}

function handleSetTrackedCreatureSummoned(state: Character, action: ActionOf<"SET_TRACKED_CREATURE_SUMMONED">): Character {
  const ctx = buildCreatureSourceContext(state);
  const registry = trackedCreatureRegistry();
  const source = registry.get(
    state.trackedCreatures.find((row) => row.id === action.id)?.sourceKey ?? "",
  );

  if (!action.summoned) {
    let nextState = state;
    const target = state.trackedCreatures.find((row) => row.id === action.id);
    if (target?.summonPayment) {
      const derived = computeDerivedStats(state);
      const speciesData = state.speciesKey ? findByKey(SPECIES, state.speciesKey) : null;
      const refundInput = buildCastSpellAvailabilityInputFromCharacter(
        state,
        derived,
        target.summonPayment.spellKey,
        activeFeatKeysFromCharacter(state),
        featChoicesResolverForCharacter(state),
        speciesData,
      );
      const refunded = applyCompanionSummonPaymentRefund(state, target.summonPayment, refundInput);
      nextState = { ...state, ...refunded };
    }
    return mapTrackedCreature(nextState, action.id, (instance) => {
      if (instance.summoned !== true) return instance;
      return {
        ...instance,
        summoned: false,
        summonPayment: undefined,
        dismissed: undefined,
      };
    });
  }

  return mapTrackedCreature(state, action.id, (instance) => {
    if (!companionSummonRequirementsMet(ctx, registry, instance)) return instance;
    if (instance.summoned === true) return instance;
    if (source?.summonSpellKey && !action.payment) return instance;
    const castSlotLevel =
      action.payment?.slotLevel ?? instance.castSlotLevel ?? source?.defaultInstanceFields(ctx).castSlotLevel;
    return {
      ...instance,
      summoned: true,
      summonPayment: action.payment,
      castSlotLevel: castSlotLevel ?? instance.castSlotLevel,
      currentHitPoints: null,
      temporaryHitPointsMax: null,
      temporaryHitPointsRemaining: null,
    };
  });
}

export function reduceCreatureActions(
  state: Character,
  action: CharacterAction,
  _tableRules: TableRules,
): Character | undefined {
  switch (action.type) {
    case "ADD_WILD_SHAPE_KNOWN_FORM":
      return handleAddWildShapeKnownForm(state, action);
    case "REMOVE_WILD_SHAPE_KNOWN_FORM":
      return handleRemoveWildShapeKnownForm(state, action);
    case "ENTER_WILD_SHAPE":
      return handleEnterWildShape(state, action);
    case "EXIT_WILD_SHAPE":
      return handleExitWildShape(state);
    case "ADD_ARTIFICER_PLAN":
      return handleAddArtificerPlan(state, action);
    case "REMOVE_ARTIFICER_PLAN":
      return handleRemoveArtificerPlan(state, action);
    case "ADD_ARTIFICER_CREATED_ITEM":
      return handleAddArtificerCreatedItem(state, action);
    case "REMOVE_ARTIFICER_CREATED_ITEM":
      return handleRemoveArtificerCreatedItem(state, action);
    case "SET_TRACKED_CREATURE_FORM":
      return handleSetTrackedCreatureForm(state, action);
    case "SET_TRACKED_CREATURE_SPIRIT_TYPE":
      return handleSetTrackedCreatureSpiritType(state, action);
    case "SET_TRACKED_CREATURE_CAST_SLOT_LEVEL":
      return handleSetTrackedCreatureCastSlotLevel(state, action);
    case "SET_TRACKED_CREATURE_CURRENT_HP":
      return handleSetTrackedCreatureCurrentHp(state, action);
    case "SET_TRACKED_CREATURE_TEMP_HP":
      return handleSetTrackedCreatureTempHp(state, action);
    case "SET_TRACKED_CREATURE_FEATURE_USE":
      return handleSetTrackedCreatureFeatureUse(state, action);
    case "DISMISS_TRACKED_CREATURE":
      return handleDismissTrackedCreature(state, action);
    case "RECALL_TRACKED_CREATURE":
      return handleRecallTrackedCreature(state, action);
    case "SET_TRACKED_CREATURE_SUMMONED":
      return handleSetTrackedCreatureSummoned(state, action);
    default:
      return undefined;
  }
}
