import { useMemo } from "react";
import type { AmmoType } from "../../data/ammunitionStats";
import { ammoBonusForType } from "../../domain/ammunition";
import { effectiveLevelPath, resolvedClassLevels } from "../../domain/classLevels";
import {
  buildClassFeatureActionCards,
  buildClassFeatureCards,
  buildClassFeaturePoolTrackers,
  buildClassFeatureUseTrackers,
  buildInvocationActionCards,
  buildMasteryRiderCards,
  buildWeaponMasteryEmptyPrompt,
  effectiveWeaponProficiencyGrants,
} from "../../domain/classFeatures";
import { buildCombatActions, type CombatCard } from "../../domain/combatActions";
import type { DerivedStats } from "../../domain/deriveCharacter";
import { buildFeatSpecialFeatureCards, buildFeatSpellUseTrackers, buildFeatUseTrackers } from "../../domain/featEffects";
import { featChoicesResolverForCharacter, featWeaponMasteryPicksFromCharacter } from "../../domain/featSlots";
import { collectArmoryChargeTrackers } from "../../domain/genericVariantResolve";
import { ownedMagicItemWeapons } from "../../domain/magicItemWeapons";
import {
  buildSpeciesFeatureActionCards,
  buildSpeciesFeatureCards,
  buildSpeciesFeatureUseTrackers,
} from "../../domain/speciesFeatures";
import { buildCombatSpellCards } from "../../domain/spellCombat";
import {
  allPerClassSpellPicks,
  buildAllGrantedSpells,
  buildCharacterSpellEntries,
  isMulticlassCharacter,
  unionCantripPicks,
} from "../../domain/spellSelection";
import { findSubclass } from "../../domain/subclasses";
import { buildBeastAttackCards, isInWildShape } from "../../domain/wildShape";
import { useLocale } from "../../i18n/LocaleContext";
import { useMeasurementSystem } from "../../platform/measurementSystem";
import { useCharacter } from "../../state/CharacterContext";
import { activeFeatKeysFromCharacter, type Character } from "../../state/characterState";

type ColumnCards = { action: CombatCard[]; bonus: CombatCard[]; reaction: CombatCard[] };

const AMMO_TYPES: AmmoType[] = ["arrows", "bolts", "needles", "sling-bullets", "firearm-bullets"];

/** Magic ammunition attack bonus per ammo type, omitting types with no bonus. */
function ammoBonusesByType(
  magicAmmunition: Character["magicAmmunition"],
  preferredAmmoSource: Character["preferredAmmoSource"],
): Partial<Record<AmmoType, number>> {
  const bonuses: Partial<Record<AmmoType, number>> = {};
  for (const type of AMMO_TYPES) {
    const bonus = ammoBonusForType(magicAmmunition, preferredAmmoSource, type);
    if (bonus > 0) bonuses[type] = bonus;
  }
  return bonuses;
}

/** Class feature action cards plus invocations; Wild Shape's own card is hidden while transformed. */
function combineClassFeatureActions(base: ColumnCards, invocations: ColumnCards, inWildShape: boolean): ColumnCards {
  const keep = (cards: CombatCard[]) =>
    inWildShape ? cards.filter((card) => card.traitSlug !== "wild-shape") : cards;
  return {
    action: [...keep(base.action), ...invocations.action],
    bonus: [...keep(base.bonus), ...invocations.bonus],
    reaction: [...keep(base.reaction), ...invocations.reaction],
  };
}

function featSpellUsesBySpellKey(trackers: ReturnType<typeof buildFeatSpellUseTrackers>) {
  const map = new Map<string, { storageKey: string; maxUses: number }>();
  for (const tracker of trackers) {
    map.set(tracker.spellKey, { storageKey: tracker.storageKey, maxUses: tracker.maxUses });
  }
  return map;
}

/** Spell, attack and other action cards for the Actions column. */
function partitionActionColumnCards(cards: CombatCard[]) {
  const spells: CombatCard[] = [];
  const attacks: CombatCard[] = [];
  const phbActions: CombatCard[] = [];

  for (const card of cards) {
    if (card.kind === "spell") {
      spells.push(card);
    } else if (card.kind === "weapon" || card.kind === "unarmed-strike" || card.kind === "beast-attack" || card.attackMeta) {
      attacks.push(card);
    } else {
      phbActions.push(card);
    }
  }

  return { spells, attacks, phbActions };
}

function weaponProficiencyGrants(character: Character, derived: DerivedStats) {
  return [
    ...effectiveWeaponProficiencyGrants(
      derived.classData,
      character.level,
      character.classFeatureChoices,
      character.subclassKey,
    ),
    ...derived.featContributions.weaponProficiencyGrants.map((proficiency) => ({ kind: proficiency })),
  ];
}

function hasBattleSmithMagicWeaponAttacks(character: Character): boolean {
  return character.classKey === "artificer" && character.subclassKey === "battle-smith" && character.level >= 3;
}

export interface SessionResourceTrackers {
  classPoolTrackers: ReturnType<typeof buildClassFeaturePoolTrackers>;
  classUseTrackers: ReturnType<typeof buildClassFeatureUseTrackers>;
  speciesUseTrackers: ReturnType<typeof buildSpeciesFeatureUseTrackers>;
  featUseTrackers: ReturnType<typeof buildFeatUseTrackers>;
  armorChargeTrackers: ReturnType<typeof collectArmoryChargeTrackers>;
}

/** Whether the session resources pane has anything to show. */
export function hasSessionResources(hitDicePoolCount: number, trackers: SessionResourceTrackers): boolean {
  return hitDicePoolCount > 0 || Object.values(trackers).some((list: unknown[]) => list.length > 0);
}

/** Inputs and cards for class, species and feat features. */
export function useCombatFeatureModel() {
  const { character, derived } = useCharacter();
  const { t, tEntity, tGlossary } = useLocale();
  const { formatLength } = useMeasurementSystem();

  const spellcastingAbilityLabel = character.speciesSpellcastingAbility
    ? t(`rules.ability.${character.speciesSpellcastingAbility}`)
    : null;
  const subclassData = useMemo(
    () => findSubclass(character.classKey, character.subclassKey),
    [character.classKey, character.subclassKey],
  );
  const combinedWeaponMasteryPicks = useMemo(
    () => [...character.weaponMasteryPicks.filter(Boolean), ...featWeaponMasteryPicksFromCharacter(character)],
    [character],
  );

  const classFeatureInput = useMemo(
    () => ({
      classData: derived.classData,
      subclassData,
      level: character.level,
      subclassFeatureChoices: character.subclassFeatureChoices,
      subclassFeatureOptionPicks: character.subclassFeatureOptionPicks,
      weaponMasteryPicks: combinedWeaponMasteryPicks,
      contributions: derived.classFeatureContributions,
      abilityModifiers: derived.abilityModifiers,
      formatMeta: (key: string, params?: Record<string, string | number>) => t(key, params),
      weaponLabel: (key: string, fallback: string) => tEntity("catalog.weapons", key, "name", fallback),
      masteryLabel: (mastery: string) => tGlossary("weaponProperty", mastery),
    }),
    [
      derived.classData,
      derived.classFeatureContributions,
      derived.abilityModifiers,
      subclassData,
      character.subclassFeatureChoices,
      character.subclassFeatureOptionPicks,
      character.level,
      combinedWeaponMasteryPicks,
      t,
      tEntity,
      tGlossary,
    ],
  );

  const speciesFeatureInput = useMemo(
    () => ({
      speciesData: derived.speciesData,
      lineageKey: character.speciesLineageKey,
      level: character.level,
      speciesFeatureChoices: character.speciesFeatureChoices,
      speciesCantripSwapAvailable: character.speciesCantripSwapAvailable,
      contributions: { ...derived.speciesFeatureContributions, darkvisionFeet: derived.darkvisionFeet },
      spellcastingAbility: spellcastingAbilityLabel,
      formatMeta: (key: string, params?: Record<string, string | number>) => t(key, params),
      formatLength,
    }),
    [
      derived.speciesData,
      derived.speciesFeatureContributions,
      derived.darkvisionFeet,
      character.speciesLineageKey,
      character.speciesFeatureChoices,
      character.speciesCantripSwapAvailable,
      character.level,
      spellcastingAbilityLabel,
      formatLength,
      t,
    ],
  );

  const activeFeatKeys = useMemo(() => activeFeatKeysFromCharacter(character), [character]);
  const featChoicesFor = useMemo(() => featChoicesResolverForCharacter(character), [character]);

  const classUseTrackers = useMemo(
    () =>
      buildClassFeatureUseTrackers(
        derived.classData,
        character.level,
        derived.abilityModifiers,
        subclassData,
        "combat",
        character.subclassFeatureChoices,
      ),
    [derived.classData, derived.abilityModifiers, subclassData, character.subclassFeatureChoices, character.level],
  );
  const classPoolTrackers = useMemo(
    () => buildClassFeaturePoolTrackers(derived.classData, character.level, derived.abilityModifiers, subclassData),
    [derived.classData, derived.abilityModifiers, subclassData, character.level],
  );
  const speciesUseTrackers = useMemo(
    () =>
      buildSpeciesFeatureUseTrackers(
        derived.speciesData,
        character.speciesLineageKey,
        character.level,
        derived.abilityModifiers,
      ),
    [derived.speciesData, character.speciesLineageKey, character.level, derived.abilityModifiers],
  );
  const featUseTrackers = useMemo(
    () =>
      buildFeatUseTrackers({
        activeFeatKeys,
        proficiencyBonus: derived.proficiencyBonus,
        abilityModifiers: derived.abilityModifiers,
      }),
    [activeFeatKeys, derived.proficiencyBonus, derived.abilityModifiers],
  );
  const armorChargeTrackers = useMemo(
    () => collectArmoryChargeTrackers({ weapons: [], armor: character.armor }),
    [character.armor],
  );

  const masteryRiderCards = useMemo(
    () =>
      buildMasteryRiderCards(
        combinedWeaponMasteryPicks,
        (mastery) => tGlossary("weaponProperty", mastery),
        (mastery) => tGlossary("weaponMasteryDesc", mastery),
      ),
    [combinedWeaponMasteryPicks, tGlossary],
  );
  const weaponMasteryEmptyPrompt = useMemo(
    () =>
      buildWeaponMasteryEmptyPrompt(
        effectiveLevelPath(character),
        combinedWeaponMasteryPicks,
        derived.classFeatureContributions,
      ),
    [character, combinedWeaponMasteryPicks, derived.classFeatureContributions],
  );
  const classFeatureCards = useMemo(() => buildClassFeatureCards(classFeatureInput), [classFeatureInput]);
  const speciesFeatureCards = useMemo(() => buildSpeciesFeatureCards(speciesFeatureInput), [speciesFeatureInput]);
  const featSpecialFeatureCards = useMemo(
    () =>
      buildFeatSpecialFeatureCards({
        feats: derived.feats,
        level: character.level,
        abilityModifiers: derived.abilityModifiers,
        featChoicesFor,
      }),
    [derived.feats, character.level, derived.abilityModifiers, featChoicesFor],
  );

  return {
    combinedWeaponMasteryPicks,
    classFeatureInput,
    speciesFeatureInput,
    activeFeatKeys,
    featChoicesFor,
    trackers: {
      classPoolTrackers,
      classUseTrackers,
      speciesUseTrackers,
      featUseTrackers,
      armorChargeTrackers,
    } satisfies SessionResourceTrackers,
    masteryRiderCards,
    weaponMasteryEmptyPrompt,
    classFeatureCards,
    speciesFeatureCards,
    featSpecialFeatureCards,
  };
}

export type CombatFeatureModel = ReturnType<typeof useCombatFeatureModel>;

function useCharacterSpellEntries(activeFeatKeys: string[], featChoicesFor: CombatFeatureModel["featChoicesFor"]) {
  const { character, derived } = useCharacter();
  const levelPath = effectiveLevelPath(character);
  const classLevels = useMemo(() => resolvedClassLevels(levelPath), [levelPath]);
  const isMulticlass = isMulticlassCharacter(character);
  const spellSlots = derived.spellcasting?.slotsByLevel;

  const grantedSpells = useMemo(
    () =>
      buildAllGrantedSpells({
        speciesCantrips: derived.speciesFeatureContributions.cantrips,
        speciesPreparedSpells: derived.speciesFeatureContributions.preparedSpells,
        classKey: character.classKey,
        subclassKey: character.subclassKey,
        subclassFeatureChoices: character.subclassFeatureChoices,
        classFeatureOptionPicks: character.classFeatureOptionPicks,
        classFeatureSpellPicks: character.classFeatureSpellPicks,
        level: character.level,
        activeFeatKeys,
        featChoicesFor,
        spellSlots,
      }),
    [
      derived.speciesFeatureContributions,
      character.classKey,
      character.subclassKey,
      character.subclassFeatureChoices,
      character.classFeatureOptionPicks,
      character.classFeatureSpellPicks,
      character.level,
      activeFeatKeys,
      featChoicesFor,
      spellSlots,
    ],
  );

  return useMemo(
    () =>
      buildCharacterSpellEntries({
        cantripPicks: unionCantripPicks(character),
        spellPicks: isMulticlass ? allPerClassSpellPicks(character, classLevels) : character.spellPicks,
        granted: grantedSpells,
        alwaysPreparedPicks: character.alwaysPreparedSpellPicks,
      }),
    [character, classLevels, grantedSpells, isMulticlass],
  );
}

function useSpellActionCards(features: CombatFeatureModel, inWildShape: boolean) {
  const { character, derived } = useCharacter();
  const { locale, tEntity } = useLocale();
  const { activeFeatKeys } = features;
  const characterSpells = useCharacterSpellEntries(activeFeatKeys, features.featChoicesFor);
  const spellCastContext = useMemo(
    () => ({
      classAttackBonus: derived.spellcasting?.attackBonus,
      classSaveDc: derived.spellcasting?.saveDc,
      abilityModifiers: derived.abilityModifiers,
      proficiencyBonus: derived.proficiencyBonus,
      speciesSpellcastingAbility: character.speciesSpellcastingAbility,
      characterLevel: character.level,
      hasSpellSniper: activeFeatKeys.includes("spell-sniper"),
    }),
    [
      derived.spellcasting?.attackBonus,
      derived.spellcasting?.saveDc,
      derived.abilityModifiers,
      derived.proficiencyBonus,
      character.speciesSpellcastingAbility,
      character.level,
      activeFeatKeys,
    ],
  );
  const spellActions = useMemo(
    () =>
      inWildShape
        ? { action: [], bonus: [], reaction: [] }
        : buildCombatSpellCards(characterSpells, spellCastContext, {
            locale,
            spellName: (key, fallback) => tEntity("catalog.spells", key, "name", fallback),
          }),
    [inWildShape, characterSpells, spellCastContext, locale, tEntity],
  );
  const hasMageArmor = useMemo(
    () => characterSpells.some((entry) => entry.spellKey === "mage-armor"),
    [characterSpells],
  );
  return { spellActions, hasMageArmor };
}

/** Action, bonus action and reaction cards, plus the trackers the cards embed. */
export function useCombatActionsModel(features: CombatFeatureModel) {
  const { character, derived } = useCharacter();
  const { t } = useLocale();
  const inWildShape = isInWildShape(character);
  const { spellActions, hasMageArmor } = useSpellActionCards(features, inWildShape);
  const { classFeatureInput, speciesFeatureInput, trackers } = features;

  const beastAttackCards = useMemo(
    () => (derived.wildShapeForm ? buildBeastAttackCards(derived.wildShapeForm) : undefined),
    [derived.wildShapeForm],
  );
  const invocationActions = useMemo(
    () =>
      buildInvocationActionCards({
        classData: derived.classData,
        level: character.level,
        classFeatureOptionPicks: character.classFeatureOptionPicks,
      }),
    [derived.classData, character.level, character.classFeatureOptionPicks],
  );
  const classFeatureActions = useMemo(
    () => combineClassFeatureActions(buildClassFeatureActionCards(classFeatureInput), invocationActions, inWildShape),
    [classFeatureInput, invocationActions, inWildShape],
  );
  const ammoBonuses = useMemo(
    () => ammoBonusesByType(character.magicAmmunition, character.preferredAmmoSource),
    [character.magicAmmunition, character.preferredAmmoSource],
  );
  const magicItemWeapons = useMemo(() => ownedMagicItemWeapons(character.adventuringGear), [character.adventuringGear]);

  const actions = useMemo(
    () =>
      buildCombatActions({
        speciesKey: character.speciesKey,
        weapons: character.weapons,
        abilityModifiers: derived.abilityModifiers,
        proficiencyBonus: derived.proficiencyBonus,
        feats: derived.feats,
        rangedAttackBonus: derived.featContributions.rangedAttackBonus,
        lightExtraAttackAddsAbilityMod: derived.featContributions.lightExtraAttackAddsAbilityMod,
        unarmedDamageDie: derived.featContributions.unarmedDamageDie,
        weaponMasteryPicks: features.combinedWeaponMasteryPicks,
        weaponProficiencyGrants: weaponProficiencyGrants(character, derived),
        martialArtsDie: derived.classFeatureContributions.martialArtsDie,
        classFeatureActions,
        speciesFeatureActions: buildSpeciesFeatureActionCards(speciesFeatureInput),
        spellActions,
        beastAttackCards,
        weaponDamageBonuses: derived.magicItemContributions.weaponDamageBonuses,
        featWeaponDamageRules: derived.featContributions.weaponDamageBonusRules,
        ammoBonusesByType: ammoBonuses,
        magicItemWeapons,
        battleSmithMagicWeaponAttacks: hasBattleSmithMagicWeaponAttacks(character),
      }),
    [
      character,
      derived,
      magicItemWeapons,
      features.combinedWeaponMasteryPicks,
      classFeatureActions,
      speciesFeatureInput,
      spellActions,
      beastAttackCards,
      ammoBonuses,
    ],
  );

  const actionSubsections = useMemo(() => {
    const { spells, attacks, phbActions } = partitionActionColumnCards(actions.actions);
    return [
      { id: "spells", title: t("combat.actionSubsection.spells"), cards: spells },
      { id: "attacks", title: t("combat.actionSubsection.attacks"), cards: attacks },
      { id: "actions", title: t("combat.actionSubsection.actions"), cards: phbActions },
    ].filter((subsection) => subsection.cards.length > 0);
  }, [actions.actions, t]);

  const featSpellUseTrackers = useMemo(
    () =>
      buildFeatSpellUseTrackers({
        activeFeatKeys: features.activeFeatKeys,
        featChoicesFor: features.featChoicesFor,
        proficiencyBonus: derived.proficiencyBonus,
      }),
    [features.activeFeatKeys, features.featChoicesFor, derived.proficiencyBonus],
  );
  const featSpellUseBySpellKey = useMemo(() => featSpellUsesBySpellKey(featSpellUseTrackers), [featSpellUseTrackers]);
  const classUseTrackerByKey = useMemo(
    () => new Map(trackers.classUseTrackers.map((tracker) => [tracker.featureKey, tracker])),
    [trackers.classUseTrackers],
  );
  const speciesUseTrackerByKey = useMemo(
    () => new Map(trackers.speciesUseTrackers.map((tracker) => [tracker.featureKey, tracker])),
    [trackers.speciesUseTrackers],
  );
  const featUseTrackerByKey = useMemo(
    () => new Map(trackers.featUseTrackers.map((tracker) => [tracker.featKey, tracker])),
    [trackers.featUseTrackers],
  );

  return {
    actions,
    actionSubsections,
    hasMageArmor,
    featSpellUseBySpellKey,
    classUseTrackerByKey,
    speciesUseTrackerByKey,
    featUseTrackerByKey,
  };
}
