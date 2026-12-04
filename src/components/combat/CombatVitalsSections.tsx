import { ARMOR, findByKey } from "../../data";
import { localizedVariantDisplayName } from "../../domain/genericVariantDisplay";
import { findGenericVariant } from "../../domain/genericVariantMatcher";
import { combatHitPointsMutationForDisplayTarget, displayHitPointsAfterBulkChange } from "../../domain/hitPoints";
import { formatModifier } from "../../domain/modifiers";
import { formatSpeciesFeatureCombatTitle } from "../../domain/speciesFeatures";
import { useLocale } from "../../i18n/LocaleContext";
import { useCharacter } from "../../state/CharacterContext";
import type { Character } from "../../state/characterState";
import { CollapsiblePane } from "../CollapsiblePane";
import styles from "./Combat.module.css";
import { classFeatureUseTrackerLabel, featUseTrackerLabel } from "./combatTrackerLabels";
import { HitPointsBlock } from "./HitPointsBlock";
import { ResourceCounter } from "./ResourceCounter";
import type { SessionResourceTrackers } from "./useCombatSessionModel";
import { UsesCounter } from "./UsesCounter";

export interface ConcentrationReminder {
  spellKey: string;
  damageTaken: number;
}

function useHitPointHandlers(onConcentrationCheck: (reminder: ConcentrationReminder) => void) {
  const { character, derived, dispatch } = useCharacter();
  const maxHp = derived.hitPoints;

  function scheduleConcentrationReminder(damageTaken: number) {
    if (damageTaken <= 0 || character.concentrationSpellKey == null) return;
    const spellKey = character.concentrationSpellKey;
    requestAnimationFrame(() => onConcentrationCheck({ spellKey, damageTaken }));
  }

  function applyHitPointsDisplayTarget(displayTarget: number, concentrationDamageTaken?: number) {
    if (maxHp == null) return;
    const mutation = combatHitPointsMutationForDisplayTarget({
      maxHitPoints: maxHp,
      baseCurrent: character.currentHitPoints ?? maxHp,
      temporaryHitPointsMax: character.temporaryHitPointsMax,
      temporaryHitPointsRemaining: character.temporaryHitPointsRemaining,
      displayTarget,
    });
    if (!mutation) return;
    if (mutation.kind === "damage") {
      dispatch({ type: "APPLY_DAMAGE", amount: mutation.amount });
      scheduleConcentrationReminder(concentrationDamageTaken ?? mutation.amount);
      return;
    }
    dispatch({ type: "SET_CURRENT_HIT_POINTS", value: mutation.baseValue ?? maxHp });
  }

  function applyBulkHitPointsChange(mode: "damage" | "heal", amount: number) {
    if (maxHp == null) return;
    const tempRemaining = character.temporaryHitPointsRemaining ?? 0;
    const tempBonus = character.temporaryHitPointsMax != null && tempRemaining > 0 ? tempRemaining : 0;
    const displayTarget = displayHitPointsAfterBulkChange({
      displayCurrent: (character.currentHitPoints ?? maxHp) + tempBonus,
      displayCap: maxHp + tempBonus,
      mode,
      amount,
    });
    applyHitPointsDisplayTarget(displayTarget, mode === "damage" ? amount : undefined);
  }

  return {
    setCurrentHp: (displayValue: number) => applyHitPointsDisplayTarget(displayValue),
    applyBulkHitPointsChange,
  };
}

function HitPointsCard({ onConcentrationCheck }: { onConcentrationCheck: (reminder: ConcentrationReminder) => void }) {
  const { character, derived, dispatch } = useCharacter();
  const { t } = useLocale();
  const { setCurrentHp, applyBulkHitPointsChange } = useHitPointHandlers(onConcentrationCheck);
  const maxHp = derived.hitPoints;
  const currentHp = character.currentHitPoints ?? maxHp;
  if (maxHp == null || currentHp == null) {
    return (
      <div className={styles.statCard}>
        <p className={styles.statLabel}>{t("combat.hitPoints")}</p>
        <p className={styles.statValue}>{t("combat.emptyColumn")}</p>
      </div>
    );
  }
  return (
    <HitPointsBlock
      maxHp={maxHp}
      currentHp={currentHp}
      maxHpBonus={character.hitPointMaxBonus}
      tempMax={character.temporaryHitPointsMax}
      tempRemaining={character.temporaryHitPointsRemaining}
      onHpChange={setCurrentHp}
      onHpBulkChange={applyBulkHitPointsChange}
      onMaxHpBonusApply={(amount) => dispatch({ type: "APPLY_HIT_POINT_MAX_BONUS", amount })}
      onMaxHpBonusClear={() => dispatch({ type: "CLEAR_HIT_POINT_MAX_BONUS" })}
      onTempChange={(max, remaining) => dispatch({ type: "SET_TEMPORARY_HIT_POINTS", max, remaining })}
    />
  );
}

function ArmorClassVariant({ label, value }: { label: string; value: number | null | undefined }) {
  return (
    <div className={styles.acVariant}>
      <span className={styles.acVariantLabel}>{label}</span>
      <span className={styles.acVariantValue}>{value}</span>
    </div>
  );
}

function ArmorClassCard({ hasMageArmor }: { hasMageArmor: boolean }) {
  const { derived } = useCharacter();
  const { t } = useLocale();
  const showMageArmorAc =
    hasMageArmor && !derived.isWearingBodyArmor && derived.armorClassWithMageArmorWithoutShield != null;
  const hasEquippedShield = derived.armorClassWithShield !== derived.armorClassWithoutShield;
  return (
    <div className={`${styles.statCard} ${styles.acCardCompact} ${styles.acCardWide}`}>
      <p className={styles.statLabel}>{t("combat.armorClass")}</p>
      <div className={styles.acVariants}>
        {showMageArmorAc && hasEquippedShield ? (
          <ArmorClassVariant label={t("combat.mageArmorWithShield")} value={derived.armorClassWithMageArmor} />
        ) : null}
        {showMageArmorAc ? (
          <ArmorClassVariant label={t("combat.mageArmor")} value={derived.armorClassWithMageArmorWithoutShield} />
        ) : null}
        {hasEquippedShield ? (
          <ArmorClassVariant label={t("combat.armorWithShield")} value={derived.armorClassWithShield} />
        ) : null}
        <ArmorClassVariant label={t("combat.armor")} value={derived.armorClassWithoutShield} />
      </div>
    </div>
  );
}

/** Hit points, Heroic Inspiration, Armor Class, Initiative and Passive Perception. */
export function VitalsHeaderStats({
  hasMageArmor,
  onConcentrationCheck,
}: {
  hasMageArmor: boolean;
  onConcentrationCheck: (reminder: ConcentrationReminder) => void;
}) {
  const { character, derived, dispatch } = useCharacter();
  const { t } = useLocale();
  const inspiration = t("combat.heroicInspiration");
  return (
    <div className={styles.combatHeaderStats}>
      <HitPointsCard onConcentrationCheck={onConcentrationCheck} />

      <div className={styles.secondaryStatRow}>
        <ResourceCounter
          id="heroic-inspiration"
          label={inspiration}
          current={character.heroicInspiration}
          max={1}
          decreaseLabel={t("combat.decreaseUses", { feature: inspiration })}
          increaseLabel={t("combat.increaseUses", { feature: inspiration })}
          currentLabel={t("combat.currentUses", { feature: inspiration })}
          onChange={(value) => dispatch({ type: "SET_HEROIC_INSPIRATION", value })}
        />

        <ArmorClassCard hasMageArmor={hasMageArmor} />

        <div className={`${styles.statCard} ${styles.initiativeCardCompact}`}>
          <p className={styles.statLabel}>{t("combat.initiative")}</p>
          <p className={styles.statValue}>{formatModifier(derived.initiative)}</p>
        </div>

        <div className={styles.statCard}>
          <p className={styles.statLabel}>{t("combat.passivePerception")}</p>
          <p className={styles.statValue}>{10 + derived.skillBonuses.perception}</p>
        </div>
      </div>
    </div>
  );
}

function armorChargeTrackerName(
  tracker: SessionResourceTrackers["armorChargeTrackers"][number],
  armor: Character["armor"],
  tEntity: ReturnType<typeof useLocale>["tEntity"],
): string {
  const piece = armor.find((entry) => entry.id === tracker.instanceId);
  const armorData = piece ? findByKey(ARMOR, piece.key) : null;
  const baseName = piece && armorData ? tEntity("catalog.armor", piece.key, "name", armorData.name) : tracker.instanceId;
  return localizedVariantDisplayName(baseName, findGenericVariant(piece?.variantKey), tEntity);
}

function HitDiceCounters() {
  const { derived, dispatch } = useCharacter();
  const { t } = useLocale();
  return derived.hitDicePools.map((pool) => (
    <ResourceCounter
      key={pool.die}
      id={`current-hit-dice-${pool.die}`}
      label={t("combat.hitDice", { die: pool.die })}
      current={pool.current}
      max={pool.max}
      decreaseLabel={t("combat.decreaseHitDice")}
      increaseLabel={t("combat.increaseHitDice")}
      currentLabel={t("combat.currentHitDice")}
      onChange={(value) => dispatch({ type: "SET_HIT_DICE_REMAINING", die: pool.die, value })}
    />
  ));
}

function ClassResourceCounters({ trackers }: { trackers: SessionResourceTrackers }) {
  const { character, dispatch } = useCharacter();
  const { t, tEntity } = useLocale();
  return (
    <>
      {trackers.classPoolTrackers.map((tracker) => (
        <UsesCounter
          key={tracker.id}
          id={`class-feature-pool-${tracker.featureKey}`}
          label={tEntity("catalog.classes", tracker.catalogEntityKey, "name", tracker.name)}
          current={character.classFeaturePoolRemaining[tracker.featureKey] ?? 0}
          max={tracker.maxHp}
          onChange={(value) =>
            dispatch({ type: "SET_CLASS_FEATURE_POOL_REMAINING", featureKey: tracker.featureKey, value })
          }
          t={t}
        />
      ))}
      {trackers.classUseTrackers.map((tracker) => (
        <UsesCounter
          key={tracker.id}
          id={`class-feature-uses-${tracker.featureKey}`}
          label={classFeatureUseTrackerLabel(tracker, character.level, t, tEntity)}
          current={character.classFeatureUses[tracker.featureKey] ?? tracker.maxUses}
          max={tracker.maxUses}
          onChange={(value) => dispatch({ type: "SET_CLASS_FEATURE_USES", featureKey: tracker.featureKey, value })}
          t={t}
        />
      ))}
    </>
  );
}

function SpeciesFeatAndArmorCounters({ trackers }: { trackers: SessionResourceTrackers }) {
  const { character, dispatch } = useCharacter();
  const { t, tEntity } = useLocale();
  const setFeatSpellUses = (featKey: string, value: number) => dispatch({ type: "SET_FEAT_SPELL_USES", featKey, value });
  return (
    <>
      {trackers.speciesUseTrackers.map((tracker) => (
        <UsesCounter
          key={tracker.id}
          id={`species-feature-uses-${tracker.featureKey}`}
          label={formatSpeciesFeatureCombatTitle(tracker.speciesKey, tracker.featureKey, tracker.name, t, tEntity)}
          current={character.speciesFeatureUses[tracker.featureKey] ?? tracker.maxUses}
          max={tracker.maxUses}
          onChange={(value) => dispatch({ type: "SET_SPECIES_FEATURE_USES", featureKey: tracker.featureKey, value })}
          t={t}
        />
      ))}
      {trackers.featUseTrackers.map((tracker) => (
        <UsesCounter
          key={tracker.id}
          id={`feat-uses-${tracker.featKey}`}
          label={featUseTrackerLabel(tracker, t, tEntity)}
          current={character.featSpellUses[tracker.featKey] ?? tracker.maxUses}
          max={tracker.maxUses}
          onChange={(value) => setFeatSpellUses(tracker.featKey, value)}
          t={t}
        />
      ))}
      {trackers.armorChargeTrackers.map((tracker) => (
        <UsesCounter
          key={tracker.storageKey}
          id={`armory-charges-${tracker.instanceId}`}
          label={armorChargeTrackerName(tracker, character.armor, tEntity)}
          current={character.featSpellUses[tracker.storageKey] ?? tracker.maxUses}
          max={tracker.maxUses}
          onChange={(value) => setFeatSpellUses(tracker.storageKey, value)}
          t={t}
        />
      ))}
    </>
  );
}

/** Hit dice and every limited-use feature counter, in one pane. */
export function SessionResourcesPane({ trackers }: { trackers: SessionResourceTrackers }) {
  const { t } = useLocale();
  return (
    <CollapsiblePane defaultOpen title={<span className={styles.sectionCaption}>{t("combat.sessionResources")}</span>}>
      <div className={`${styles.statRow} ${styles.sessionResourcesRow}`}>
        <HitDiceCounters />
        <ClassResourceCounters trackers={trackers} />
        <SpeciesFeatAndArmorCounters trackers={trackers} />
      </div>
    </CollapsiblePane>
  );
}
