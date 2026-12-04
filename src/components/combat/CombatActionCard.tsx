import { useState, type SyntheticEvent } from "react";
import { findByKey, WEAPONS } from "../../data";
import type { AmmoType } from "../../data/ammunitionStats";
import {
  ammunitionRemaining,
  ammunitionTypeForWeapon,
  isThrownWeapon,
  magicAmmoStackRemaining,
  magicAmmoStacksForType,
  resolvePreferredMagicAmmoId,
  shouldConsumeAmmunition,
  shouldConsumeThrownQuantity,
  weaponQuantity,
} from "../../domain/ammunition";
import type { ClassFeatureUseTracker } from "../../domain/classFeatures";
import type { CombatCard } from "../../domain/combatActions";
import type { FeatUseTracker } from "../../domain/featEffects";
import type { SpeciesFeatureUseTracker } from "../../domain/speciesFeatures";
import { findSpellByKey } from "../../domain/spellSelection";
import type { useLocale } from "../../i18n/LocaleContext";
import { localizeCombatCard } from "../../i18n/localizeCombatCard";
import { useMeasurementSystem } from "../../platform/measurementSystem";
import type { Character } from "../../state/characterState";
import { CatalogProse } from "../CatalogProse";
import { CollapsiblePane } from "../CollapsiblePane";
import { SpellCastControl } from "../spells/SpellCastControl";
import styles from "./Combat.module.css";
import { CombatReferenceOptions } from "./CombatReferenceOptions";
import { embeddedClassFeatureUsesLabel, embeddedUsesLabel } from "./combatTrackerLabels";
import { ReferenceTablePane } from "./ReferenceTablePane";
import { ResourceCounter } from "./ResourceCounter";
import { UsesCounter } from "./UsesCounter";

type Translate = ReturnType<typeof useLocale>["t"];
type TranslateEntity = ReturnType<typeof useLocale>["tEntity"];
type LocalizedCard = ReturnType<typeof localizeCombatCard>;
type WeaponAmmoType = NonNullable<ReturnType<typeof ammunitionTypeForWeapon>>;

/** Character state, trackers and handlers every action card can draw on. */
export interface ActionCardResources {
  characterLevel: number;
  extraAttackCount: number;
  characterWeapons: Character["weapons"];
  ammunitionRemaining: Character["ammunitionRemaining"];
  magicAmmunition: Character["magicAmmunition"];
  preferredAmmoSource: Character["preferredAmmoSource"];
  featSpellUses: Character["featSpellUses"];
  featSpellUseBySpellKey: Map<string, { storageKey: string; maxUses: number }>;
  featUseTrackerByKey: Map<string, FeatUseTracker>;
  speciesFeatureUses: Character["speciesFeatureUses"];
  speciesUseTrackerByKey: Map<string, SpeciesFeatureUseTracker>;
  classFeatureUses: Character["classFeatureUses"];
  classUseTrackerByKey: Map<string, ClassFeatureUseTracker>;
  onWeaponQuantityChange: (weaponId: string, value: number) => void;
  onAmmunitionRemainingChange: (ammoType: WeaponAmmoType, value: number) => void;
  onMagicAmmunitionRemainingChange: (stackId: string, value: number) => void;
  onPreferredAmmoSourceChange: (ammoType: AmmoType, magicStackId: string | null) => void;
  onFeatSpellUsesChange: (storageKey: string, value: number) => void;
  onSpeciesFeatureUsesChange: (featureKey: string, value: number) => void;
  onClassFeatureUsesChange: (featureKey: string, value: number) => void;
  t: Translate;
  tEntity: TranslateEntity;
  tGlossary: ReturnType<typeof useLocale>["tGlossary"];
}

type ActionCardTitleEmphasis = "spellAttack";

function actionCardTitleClass(
  card: CombatCard,
  titleEmphasis: ActionCardTitleEmphasis | undefined,
  stylesModule: typeof styles,
): string | undefined {
  if (card.kind === "class-feature" || card.kind === "species-trait") {
    return stylesModule.featureActionTitle;
  }
  if (titleEmphasis === "spellAttack") {
    return stylesModule.spellAttackTitle;
  }
  return undefined;
}

/** One combat column (actions, bonus actions or reactions), optionally split into subsections. */
export function ActionColumn({
  title,
  cards,
  subsections,
  empty,
  resources,
}: {
  title: string;
  cards?: CombatCard[];
  subsections?: { id: string; title: string; cards: CombatCard[] }[];
  empty?: string;
  resources: ActionCardResources;
}) {
  const resolvedCards = cards ?? subsections?.flatMap((subsection) => subsection.cards) ?? [];
  return (
    <CollapsiblePane title={title}>
      {resolvedCards.length === 0 ? (
        <p className={styles.empty}>{empty ?? resources.t("combat.emptyColumn")}</p>
      ) : null}
      {resolvedCards.length > 0 && subsections ? (
        <div className={styles.actionSubsections}>
          {subsections.map((subsection) => (
            <CollapsiblePane key={subsection.id} title={subsection.title} variant="nested" defaultOpen={false}>
              <ActionCardList
                cards={subsection.cards}
                titleEmphasis={
                  subsection.id === "spells" || subsection.id === "attacks" ? "spellAttack" : undefined
                }
                resources={resources}
              />
            </CollapsiblePane>
          ))}
        </div>
      ) : null}
      {resolvedCards.length > 0 && !subsections ? (
        <ActionCardList cards={resolvedCards} resources={resources} />
      ) : null}
    </CollapsiblePane>
  );
}

function ActionCardList({
  cards,
  titleEmphasis,
  resources,
}: {
  cards: CombatCard[];
  titleEmphasis?: ActionCardTitleEmphasis;
  resources: ActionCardResources;
}) {
  return (
    <div className={styles.cards}>
      {cards.map((card) => (
        <CombatActionCard key={card.id} card={card} titleEmphasis={titleEmphasis} resources={resources} />
      ))}
    </div>
  );
}

function ActionCardTitle({
  card,
  localized,
  className,
  extraAttackCount,
  t,
}: {
  card: CombatCard;
  localized: LocalizedCard;
  className: string | undefined;
  extraAttackCount: number;
  t: Translate;
}) {
  return (
    <h4 className={className}>
      {localized.name}
      {card.kind === "weapon" && extraAttackCount >= 2 ? (
        <>
          {" "}
          <span className={styles.spellTitleMeta}>({t("combat.extraAttackCount", { count: extraAttackCount })})</span>
        </>
      ) : null}
      {card.kind === "spell" && localized.spellLevelSchool ? (
        <>
          {" "}
          <span className={styles.spellTitleMeta}>({localized.spellLevelSchool})</span>
        </>
      ) : null}
    </h4>
  );
}

function ActionCardMetaLines({ card, localized }: { card: CombatCard; localized: LocalizedCard }) {
  const isSpell = card.kind === "spell";
  return (
    <>
      {!isSpell && localized.meta ? <p className={styles.meta}>{localized.meta}</p> : null}
      {localized.offHandMeta ? <p className={styles.metaOffHand}>{localized.offHandMeta}</p> : null}
      {localized.spellLines?.map((line) => (
        <p key={line} className={styles.spellMetaLine}>
          {line}
        </p>
      ))}
      {isSpell && localized.spellAttackLine ? <p className={styles.meta}>{localized.spellAttackLine}</p> : null}
      {isSpell && localized.spellDamageLine ? <p className={styles.meta}>{localized.spellDamageLine}</p> : null}
      {isSpell && localized.meta ? <p className={styles.meta}>{localized.meta}</p> : null}
    </>
  );
}

interface WeaponResource {
  label: string;
  current: number;
  decreaseLabel: string;
  increaseLabel: string;
  currentLabel: string;
  onChange: (value: number) => void;
  ammoSource?: {
    label: string;
    value: string;
    options: { value: string; label: string }[];
    onChange: (value: string) => void;
  };
}

function WeaponResourceBlock({ cardId, resource }: { cardId: string; resource: WeaponResource }) {
  const ammoSource = resource.ammoSource;
  return (
    <div className={styles.weaponResource}>
      {ammoSource ? (
        <div className={styles.ammoSource}>
          <label htmlFor={`${cardId}-ammo-source`}>{ammoSource.label}</label>
          <select
            id={`${cardId}-ammo-source`}
            value={ammoSource.value}
            onChange={(event) => ammoSource.onChange(event.target.value)}
          >
            {ammoSource.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <ResourceCounter
        id={`${cardId}-remaining`}
        label={resource.label}
        current={resource.current}
        decreaseLabel={resource.decreaseLabel}
        increaseLabel={resource.increaseLabel}
        currentLabel={resource.currentLabel}
        onChange={resource.onChange}
      />
    </div>
  );
}

function EmbeddedUsesCounter(props: Parameters<typeof UsesCounter>[0]) {
  return (
    <div className={`${styles.embeddedTracker} ${styles.weaponResource}`}>
      <UsesCounter {...props} />
    </div>
  );
}

function EmbeddedClassFeatureUses({ card, resources }: { card: CombatCard; resources: ActionCardResources }) {
  const tracker = card.useTrackerClassFeatureKey
    ? resources.classUseTrackerByKey.get(card.useTrackerClassFeatureKey)
    : undefined;
  if (!tracker) return null;
  return (
    <EmbeddedUsesCounter
      id={`${card.id}-class-feature-uses`}
      label={embeddedClassFeatureUsesLabel(tracker, resources.characterLevel, resources.t)}
      current={resources.classFeatureUses[tracker.featureKey] ?? tracker.maxUses}
      max={tracker.maxUses}
      onChange={(value) => resources.onClassFeatureUsesChange(tracker.featureKey, value)}
      t={resources.t}
    />
  );
}

function EmbeddedSpeciesFeatureUses({ card, resources }: { card: CombatCard; resources: ActionCardResources }) {
  const tracker = card.useTrackerSpeciesFeatureKey
    ? resources.speciesUseTrackerByKey.get(card.useTrackerSpeciesFeatureKey)
    : undefined;
  if (!tracker) return null;
  return (
    <EmbeddedUsesCounter
      id={`${card.id}-species-feature-uses`}
      label={embeddedUsesLabel(tracker.restRecovery, resources.t)}
      current={resources.speciesFeatureUses[tracker.featureKey] ?? tracker.maxUses}
      max={tracker.maxUses}
      onChange={(value) => resources.onSpeciesFeatureUsesChange(tracker.featureKey, value)}
      t={resources.t}
    />
  );
}

function EmbeddedFeatUses({ card, resources }: { card: CombatCard; resources: ActionCardResources }) {
  const tracker = card.useTrackerFeatKey ? resources.featUseTrackerByKey.get(card.useTrackerFeatKey) : undefined;
  if (!tracker) return null;
  return (
    <EmbeddedUsesCounter
      id={`feat-uses-${tracker.featKey}-embedded-action`}
      label={embeddedUsesLabel(tracker.restRecovery, resources.t)}
      current={resources.featSpellUses[tracker.featKey] ?? tracker.maxUses}
      max={tracker.maxUses}
      onChange={(value) => resources.onFeatSpellUsesChange(tracker.featKey, value)}
      t={resources.t}
    />
  );
}

function ActionCardResourceCounters({
  card,
  localized,
  resources,
}: {
  card: CombatCard;
  localized: LocalizedCard;
  resources: ActionCardResources;
}) {
  const weaponResource = resolveWeaponResource(card, resources);
  const featSpellResource = resolveFeatSpellResource(card, resources, localized.name);
  const chargeUses = card.chargeUses;
  return (
    <>
      {weaponResource ? <WeaponResourceBlock cardId={card.id} resource={weaponResource} /> : null}
      {featSpellResource ? (
        <div className={styles.weaponResource}>
          <ResourceCounter id={`${card.id}-feat-spell-uses`} {...featSpellResource} />
        </div>
      ) : null}
      {chargeUses ? (
        <div className={styles.weaponResource}>
          <UsesCounter
            id={`${card.id}-charges`}
            label={localized.name}
            current={resources.featSpellUses[chargeUses.storageKey] ?? chargeUses.max}
            max={chargeUses.max}
            onChange={(value) => resources.onFeatSpellUsesChange(chargeUses.storageKey, value)}
            t={resources.t}
          />
        </div>
      ) : null}
    </>
  );
}

function SpellCardExtras({ card, spellName }: { card: CombatCard; spellName: string }) {
  const { formatProse } = useMeasurementSystem();
  if (card.kind !== "spell" || !card.entityKey) return null;
  return (
    <>
      {findSpellByKey(card.entityKey)?.effectOptions?.map((option) => (
        <p key={option.key} className={styles.description}>
          <strong>{option.name}.</strong> <CatalogProse variant="inline">{formatProse(option.desc)}</CatalogProse>
        </p>
      ))}
      {(card.spellMeta?.level ?? 0) >= 1 ? (
        <SpellCastControl spellKey={card.entityKey} spellName={spellName} wrapperClassName={styles.spellCastControl} />
      ) : null}
    </>
  );
}

function CombatActionCard({
  card,
  titleEmphasis,
  resources,
}: {
  card: CombatCard;
  titleEmphasis?: ActionCardTitleEmphasis;
  resources: ActionCardResources;
}) {
  const [open, setOpen] = useState(false);
  const { formatProse } = useMeasurementSystem();
  const { t, tEntity, tGlossary } = resources;
  const localized = localizeCombatCard(card, t, tEntity, tGlossary, formatProse);

  function handleToggle(event: SyntheticEvent<HTMLDetailsElement>) {
    setOpen(event.currentTarget.open);
  }

  return (
    <details className={styles.card} open={open} onToggle={handleToggle}>
      <summary className={styles.cardSummary}>
        <span className={styles.cardSummaryLeading}>
          <ActionCardTitle
            card={card}
            localized={localized}
            className={actionCardTitleClass(card, titleEmphasis, styles)}
            extraAttackCount={resources.extraAttackCount}
            t={t}
          />
          <span aria-hidden="true" className={styles.expandIndicator}>
            {open ? "(-)" : "(+)"}
          </span>
        </span>
      </summary>
      <div className={styles.cardBody}>
        <ActionCardMetaLines card={card} localized={localized} />
        <ActionCardResourceCounters card={card} localized={localized} resources={resources} />
        {localized.description ? (
          <CatalogProse className={styles.description}>{localized.description}</CatalogProse>
        ) : null}
        <EmbeddedClassFeatureUses card={card} resources={resources} />
        <EmbeddedSpeciesFeatureUses card={card} resources={resources} />
        {card.kind === "feat" && card.referenceOptions ? (
          <CombatReferenceOptions intro={card.referenceIntro} options={card.referenceOptions} />
        ) : null}
        {card.referenceTable ? (
          <ReferenceTablePane
            title={card.referenceTableTitle || t("combat.featReferenceTable")}
            options={card.referenceTable}
          />
        ) : null}
        <EmbeddedFeatUses card={card} resources={resources} />
        <SpellCardExtras card={card} spellName={localized.name} />
      </div>
    </details>
  );
}

function thrownWeaponResource(
  weaponId: string,
  characterWeapon: Character["weapons"][number],
  weaponName: string,
  resources: ActionCardResources,
): WeaponResource {
  const { t } = resources;
  return {
    label: t("combat.weaponRemaining.thrown"),
    current: weaponQuantity(characterWeapon),
    decreaseLabel: t("combat.weaponRemaining.decreaseThrown", { weapon: weaponName }),
    increaseLabel: t("combat.weaponRemaining.increaseThrown", { weapon: weaponName }),
    currentLabel: t("combat.weaponRemaining.currentThrown", { weapon: weaponName }),
    onChange: (value: number) => resources.onWeaponQuantityChange(weaponId, value),
  };
}

function ammoSourcePicker(
  ammoType: WeaponAmmoType,
  ammoName: string,
  preferredMagicId: string | null,
  resources: ActionCardResources,
): WeaponResource["ammoSource"] {
  const { magicAmmunition, t, tEntity } = resources;
  const magicStacks = magicAmmoStacksForType(magicAmmunition, ammoType).filter(
    (stack) => magicAmmoStackRemaining(magicAmmunition, stack.id) > 0,
  );
  if (magicStacks.length === 0) return undefined;
  return {
    label: t("combat.weaponRemaining.ammoSource"),
    value: preferredMagicId ?? "mundane",
    options: [
      { value: "mundane", label: t("combat.weaponRemaining.mundaneAmmo", { type: ammoName }) },
      ...magicStacks.map((stack) => ({
        value: stack.id,
        label: `${tEntity("catalog.genericVariants", stack.variantKey, "name", stack.variantKey)} (${ammoName})`,
      })),
    ],
    onChange: (value: string) => {
      resources.onPreferredAmmoSourceChange(ammoType, value === "mundane" ? null : value);
    },
  };
}

function ammunitionResource(ammoType: WeaponAmmoType, resources: ActionCardResources): WeaponResource {
  const { magicAmmunition, t } = resources;
  const ammoName = t(`equipment.ammoTypes.${ammoType}`);
  const preferredMagicId = resolvePreferredMagicAmmoId(magicAmmunition, resources.preferredAmmoSource, ammoType);
  return {
    label: t("combat.weaponRemaining.ammunition", { type: ammoName }),
    current:
      preferredMagicId != null
        ? magicAmmoStackRemaining(magicAmmunition, preferredMagicId)
        : ammunitionRemaining(resources.ammunitionRemaining, ammoType),
    decreaseLabel: t("combat.weaponRemaining.decreaseAmmo", { type: ammoName }),
    increaseLabel: t("combat.weaponRemaining.increaseAmmo", { type: ammoName }),
    currentLabel: t("combat.weaponRemaining.currentAmmo", { type: ammoName }),
    onChange: (value: number) => {
      if (preferredMagicId) resources.onMagicAmmunitionRemainingChange(preferredMagicId, value);
      else resources.onAmmunitionRemainingChange(ammoType, value);
    },
    ammoSource: ammoSourcePicker(ammoType, ammoName, preferredMagicId, resources),
  };
}

/** Thrown-weapon quantity or ammunition counter for a weapon attack card, if it consumes either. */
function resolveWeaponResource(card: CombatCard, resources: ActionCardResources): WeaponResource | null {
  if (card.kind !== "weapon" || !card.id.startsWith("weapon-")) return null;

  const weaponId = card.id.slice("weapon-".length);
  const characterWeapon = resources.characterWeapons.find((weapon) => weapon.id === weaponId);
  if (!characterWeapon) return null;

  const weaponData = findByKey(WEAPONS, characterWeapon.key);
  if (!weaponData) return null;

  if (isThrownWeapon(weaponData)) {
    if (!shouldConsumeThrownQuantity(characterWeapon)) return null;
    const weaponName = resources.tEntity("catalog.weapons", characterWeapon.key, "name", weaponData.name);
    return thrownWeaponResource(weaponId, characterWeapon, weaponName, resources);
  }

  const ammoType = ammunitionTypeForWeapon(weaponData);
  if (!ammoType || !shouldConsumeAmmunition(characterWeapon)) return null;
  return ammunitionResource(ammoType, resources);
}

/** Free-cast counter for a spell granted by a feat. */
function resolveFeatSpellResource(card: CombatCard, resources: ActionCardResources, spellName: string) {
  if (card.kind !== "spell" || !card.entityKey) return null;

  const tracker = resources.featSpellUseBySpellKey.get(card.entityKey);
  if (!tracker) return null;

  const { t } = resources;
  return {
    label: t("combat.featSpellFreeCast"),
    current: resources.featSpellUses[tracker.storageKey] ?? tracker.maxUses,
    max: tracker.maxUses,
    decreaseLabel: t("combat.decreaseFeatSpellUses", { spell: spellName }),
    increaseLabel: t("combat.increaseFeatSpellUses", { spell: spellName }),
    currentLabel: t("combat.currentFeatSpellUses", { spell: spellName }),
    onChange: (value: number) => resources.onFeatSpellUsesChange(tracker.storageKey, value),
  };
}
