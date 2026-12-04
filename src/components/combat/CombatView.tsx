import { useMemo, useState, type ChangeEvent } from "react";
import { listEquipmentActionDisplays } from "../../domain/equipmentActions";
import { useLocale } from "../../i18n/LocaleContext";
import { isNative } from "../../platform/fileIo";
import { useCombatKeepAwake } from "../../platform/useCombatKeepAwake";
import { useCharacter } from "../../state/CharacterContext";
import type { Character } from "../../state/characterState";
import { CollapsiblePane } from "../CollapsiblePane";
import { EquipmentActionDescriptionsList } from "../equipment/EquipmentActionControls";
import { PaneHeader, PaneRestActions } from "../rest/PaneRestActions";
import styles from "./Combat.module.css";
import { ActionColumn, type ActionCardResources } from "./CombatActionCard";
import { ClassFeaturesPane, SpecialTraitsPane } from "./CombatFeatureCards";
import { SessionResourcesPane, VitalsHeaderStats, type ConcentrationReminder } from "./CombatVitalsSections";
import { ConcentrationCheckDialog } from "./ConcentrationCheckDialog";
import { ConditionsBlock } from "./ConditionsBlock";
import { DeathSavesBlock } from "./DeathSavesBlock";
import { SavingThrowsBlock } from "./SavingThrowsBlock";
import {
  hasSessionResources,
  useCombatActionsModel,
  useCombatFeatureModel,
  type CombatFeatureModel,
} from "./useCombatSessionModel";

type CombatSessionVariant = "vitals" | "actions";

function KeepAwakeToggle() {
  const { t } = useLocale();
  const { enabled, setKeepAwakeEnabled, loaded } = useCombatKeepAwake(true);
  if (!isNative || !loaded) return null;

  function handleKeepAwakeChange(event: ChangeEvent<HTMLInputElement>) {
    void setKeepAwakeEnabled(event.target.checked);
  }

  return (
    <label className={styles.keepAwakeToggle}>
      <input type="checkbox" checked={enabled} onChange={handleKeepAwakeChange} />
      <span>{t("combat.keepScreenOn")}</span>
    </label>
  );
}

function VitalsSections({ features, hasMageArmor }: { features: CombatFeatureModel; hasMageArmor: boolean }) {
  const { character, derived, dispatch } = useCharacter();
  const { t } = useLocale();
  const [concentrationReminder, setConcentrationReminder] = useState<ConcentrationReminder | null>(null);
  const setDeathSaves = (successes?: number, failures?: number) =>
    dispatch({ type: "SET_DEATH_SAVES", successes, failures });

  return (
    <>
      <VitalsHeaderStats hasMageArmor={hasMageArmor} onConcentrationCheck={setConcentrationReminder} />

      <CollapsiblePane defaultOpen title={<span className={styles.sectionCaption}>{t("combat.savingThrows")}</span>}>
        <SavingThrowsBlock derived={derived} />
      </CollapsiblePane>

      <CollapsiblePane
        defaultOpen={false}
        title={<span className={styles.sectionCaption}>{t("combat.conditions")}</span>}
      >
        <ConditionsBlock />
      </CollapsiblePane>

      <ConcentrationCheckDialog
        open={concentrationReminder != null}
        spellKey={concentrationReminder?.spellKey ?? null}
        damageTaken={concentrationReminder?.damageTaken ?? 0}
        constitutionSaveModifier={derived.savingThrows.con.modifier}
        hasWarCaster={features.activeFeatKeys.includes("war-caster")}
        onDismiss={() => setConcentrationReminder(null)}
      />

      <CollapsiblePane
        defaultOpen={false}
        title={<span className={styles.sectionCaption}>{t("combat.deathSavingThrows")}</span>}
      >
        <DeathSavesBlock
          successes={character.deathSaveSuccesses}
          failures={character.deathSaveFailures}
          onSuccessesChange={(value) => setDeathSaves(value)}
          onFailuresChange={(value) => setDeathSaves(undefined, value)}
          onReset={() => setDeathSaves(0, 0)}
        />
      </CollapsiblePane>

      {hasSessionResources(derived.hitDicePools.length, features.trackers) ? (
        <SessionResourcesPane trackers={features.trackers} />
      ) : null}
    </>
  );
}

function hasWarlockInvocations(character: Character, derived: ReturnType<typeof useCharacter>["derived"]): boolean {
  return character.classKey === "warlock" && derived.classData != null && character.level >= 1;
}

function useActionCardResources(model: ReturnType<typeof useCombatActionsModel>): ActionCardResources {
  const { character, derived, dispatch } = useCharacter();
  const { t, tEntity, tGlossary } = useLocale();
  const setFeatSpellUses = (featKey: string, value: number) => dispatch({ type: "SET_FEAT_SPELL_USES", featKey, value });
  return {
    characterLevel: character.level,
    extraAttackCount: derived.extraAttackCount,
    characterWeapons: character.weapons,
    ammunitionRemaining: character.ammunitionRemaining,
    magicAmmunition: character.magicAmmunition,
    preferredAmmoSource: character.preferredAmmoSource,
    featSpellUses: character.featSpellUses,
    featSpellUseBySpellKey: model.featSpellUseBySpellKey,
    featUseTrackerByKey: model.featUseTrackerByKey,
    speciesFeatureUses: character.speciesFeatureUses,
    speciesUseTrackerByKey: model.speciesUseTrackerByKey,
    classFeatureUses: character.classFeatureUses,
    classUseTrackerByKey: model.classUseTrackerByKey,
    onWeaponQuantityChange: (id, value) => dispatch({ type: "SET_WEAPON_QUANTITY", id, value }),
    onAmmunitionRemainingChange: (ammoType, value) => dispatch({ type: "SET_AMMUNITION_REMAINING", ammoType, value }),
    onMagicAmmunitionRemainingChange: (id, value) => dispatch({ type: "SET_MAGIC_AMMUNITION_REMAINING", id, value }),
    onPreferredAmmoSourceChange: (ammoType, magicStackId) =>
      dispatch({ type: "SET_PREFERRED_AMMO_SOURCE", ammoType, magicStackId }),
    onFeatSpellUsesChange: setFeatSpellUses,
    onSpeciesFeatureUsesChange: (featureKey, value) => dispatch({ type: "SET_SPECIES_FEATURE_USES", featureKey, value }),
    onClassFeatureUsesChange: (featureKey, value) => dispatch({ type: "SET_CLASS_FEATURE_USES", featureKey, value }),
    t,
    tEntity,
    tGlossary,
  };
}

function ActionSections({
  features,
  model,
}: {
  features: CombatFeatureModel;
  model: ReturnType<typeof useCombatActionsModel>;
}) {
  const { character, derived } = useCharacter();
  const { t } = useLocale();
  const resources = useActionCardResources(model);
  const equipmentActionDisplays = useMemo(() => listEquipmentActionDisplays(character), [character]);
  const { trackers, classFeatureCards, masteryRiderCards, weaponMasteryEmptyPrompt } = features;
  const hasClassFeaturesContent =
    derived.hitDicePools.length > 0 ||
    trackers.classUseTrackers.length > 0 ||
    trackers.classPoolTrackers.length > 0 ||
    classFeatureCards.length > 0 ||
    masteryRiderCards.length > 0 ||
    weaponMasteryEmptyPrompt != null ||
    hasWarlockInvocations(character, derived);

  return (
    <>
      {features.speciesFeatureCards.length > 0 || features.featSpecialFeatureCards.length > 0 ? (
        <SpecialTraitsPane
          speciesFeatureCards={features.speciesFeatureCards}
          featSpecialFeatureCards={features.featSpecialFeatureCards}
        />
      ) : null}

      <ClassFeaturesPane
        hasContent={hasClassFeaturesContent}
        classFeatureCards={classFeatureCards}
        masteryRiderCards={masteryRiderCards}
        weaponMasteryEmptyPrompt={weaponMasteryEmptyPrompt}
      />

      {equipmentActionDisplays.length > 0 ? (
        <CollapsiblePane title={<span className={styles.sectionCaption}>{t("combat.equipmentActions")}</span>}>
          <EquipmentActionDescriptionsList />
        </CollapsiblePane>
      ) : null}

      <div className={styles.columns}>
        <ActionColumn title={t("combat.actions")} subsections={model.actionSubsections} resources={resources} />
        <ActionColumn
          title={t("combat.bonusActions")}
          cards={model.actions.bonusActions}
          empty={t("combat.noBonusActions")}
          resources={resources}
        />
        <ActionColumn title={t("combat.reactions")} cards={model.actions.reactions} resources={resources} />
      </div>
    </>
  );
}

function CombatSessionPane({ variant }: { variant: CombatSessionVariant }) {
  const { t } = useLocale();
  const features = useCombatFeatureModel();
  const model = useCombatActionsModel(features);
  const showVitals = variant === "vitals";
  const panelId = showVitals ? "panel-vitals" : "panel-actions";

  return (
    <div className={styles.pane} role="tabpanel" id={panelId} aria-labelledby={panelId}>
      <PaneHeader
        title={showVitals ? t("combat.vitalsTitle") : t("combat.actionsTitle")}
        actions={<PaneRestActions />}
      />
      <KeepAwakeToggle />
      {showVitals ? (
        <VitalsSections features={features} hasMageArmor={model.hasMageArmor} />
      ) : (
        <ActionSections features={features} model={model} />
      )}
    </div>
  );
}

export function VitalsView() {
  return <CombatSessionPane variant="vitals" />;
}

export function ActionsView() {
  return <CombatSessionPane variant="actions" />;
}
