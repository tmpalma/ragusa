import { useMemo, useState, type MouseEvent } from "react";
import { BEASTS, SPECIES, findByKey } from "../../data";
import { effectiveLevelPath, resolvedClassLevels } from "../../domain/classLevels";
import { buildCastSpellAvailabilityInputFromCharacter } from "../../domain/castSpell";
import type { AvailableCreatureSource } from "../../domain/trackedCreatures";
import { characterRitualSpellKeys } from "../../domain/spellSelection";
import {
  buildCreatureSourceContext,
  companionSummonRequirementsMet,
  trackedCreatureDisplayHp,
  trackedCreatureRegistry,
} from "../../domain/trackedCreatures";
import { featChoicesResolverForCharacter } from "../../domain/featSlots";
import { activeFeatKeysFromCharacter } from "../../state/characterState";
import { CollapsiblePane } from "../CollapsiblePane";
import { Combobox } from "../form/Combobox";
import { NumericStepper } from "../form/NumericStepper";
import { HitPointsBlock } from "../combat/HitPointsBlock";
import { CastSpellDialog } from "../spells/CastSpellDialog";
import { useLocale } from "../../i18n/LocaleContext";
import { useCharacter } from "../../state/CharacterContext";
import spellStyles from "../spells/Spells.module.css";
import { CreatureStatBlock } from "./CreatureStatBlock";
import styles from "./CreaturePane.module.css";

interface CreaturePaneProps {
  entry: AvailableCreatureSource;
}

function paneTitle(entry: AvailableCreatureSource, tEntity: ReturnType<typeof useLocale>["tEntity"]): string {
  const { definition } = entry;
  if (definition.titleField) {
    return tEntity(`catalog.${definition.titleEntityType}`, definition.titleEntityKey, definition.titleField);
  }
  return tEntity(`catalog.${definition.titleEntityType}`, definition.titleEntityKey, "name");
}

type CreatureSourceContext = ReturnType<typeof buildCreatureSourceContext>;

/** Cast availability for a summon spell, with localized source labels; null without a summon spell. */
function useSummonCastAvailability(summonSpellKey: string | undefined) {
  const { tEntity } = useLocale();
  const { character, derived } = useCharacter();
  const activeFeatKeys = useMemo(() => activeFeatKeysFromCharacter(character), [character]);
  const featChoicesFor = useMemo(() => featChoicesResolverForCharacter(character), [character]);
  const speciesData = character.speciesKey ? findByKey(SPECIES, character.speciesKey) : null;

  const ritualSpellKeys = useMemo(
    () =>
      characterRitualSpellKeys({
        character,
        classLevels: resolvedClassLevels(effectiveLevelPath(character)),
        speciesCantrips: derived.speciesFeatureContributions.cantrips,
        speciesPreparedSpells: derived.speciesFeatureContributions.preparedSpells,
        activeFeatKeys,
        featChoicesFor,
        spellSlots: derived.spellcasting?.slotsByLevel,
      }),
    [character, derived, activeFeatKeys, featChoicesFor],
  );

  return useMemo(() => {
    if (!summonSpellKey) return null;
    return {
      ...buildCastSpellAvailabilityInputFromCharacter(
        character,
        derived,
        summonSpellKey,
        activeFeatKeys,
        featChoicesFor,
        speciesData,
        ritualSpellKeys,
      ),
      featNameFor: (featKey: string) => tEntity("catalog.feats", featKey, "name", featKey),
      speciesFeatureNameFor: (featureKey: string, fallback: string) =>
        tEntity("catalog.speciesFeatures", featureKey, "name", fallback),
      classFeatureNameFor: (_featureKey: string, fallback: string) => fallback,
    };
  }, [character, derived, summonSpellKey, activeFeatKeys, featChoicesFor, speciesData, ritualSpellKeys, tEntity]);
}

function SummonCastDialog({
  id,
  summonSpellKey,
  open,
  onClose,
}: {
  id: string;
  summonSpellKey: string;
  open: boolean;
  onClose: () => void;
}) {
  const { tEntity } = useLocale();
  const { dispatch } = useCharacter();
  const availability = useSummonCastAvailability(summonSpellKey);
  if (!availability) return null;
  return (
    <CastSpellDialog
      open={open}
      spellKey={summonSpellKey}
      spellName={tEntity("catalog.spells", summonSpellKey, "name", summonSpellKey)}
      availability={availability}
      onCancel={onClose}
      onConfirm={({ actions, payment }) => {
        for (const castAction of actions) {
          dispatch(castAction);
        }
        dispatch({ type: "SET_TRACKED_CREATURE_SUMMONED", id, summoned: true, payment });
        onClose();
      }}
    />
  );
}

function DismissCreatureButton({ id, dismissed }: { id: string; dismissed: boolean | undefined }) {
  const { t } = useLocale();
  const { dispatch } = useCharacter();

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    dispatch({ type: dismissed ? "RECALL_TRACKED_CREATURE" : "DISMISS_TRACKED_CREATURE", id });
  }

  return (
    <button type="button" className={spellStyles.spellDescRemove} onClick={handleClick}>
      {dismissed ? t("companions.recall") : t("companions.dismiss")}
    </button>
  );
}

function isSpiritType(value: string | null): value is "celestial" | "fey" | "fiend" {
  return value === "celestial" || value === "fey" || value === "fiend";
}

/** Form, spirit type and cast slot level pickers, when the creature offers them. */
function CreatureChoiceControls({ entry, ctx }: { entry: AvailableCreatureSource; ctx: CreatureSourceContext }) {
  const { t, tEntity } = useLocale();
  const { dispatch } = useCharacter();
  const { definition, instance } = entry;
  const id = instance.id;

  const formOptions = useMemo(
    () =>
      definition.formOptions(ctx).map((option) => ({
        key: option.key,
        label: findByKey(BEASTS, option.key)?.name ?? tEntity("catalog.beasts", option.key, "name", option.key),
      })),
    [ctx, definition, tEntity],
  );
  const spiritOptions = useMemo(
    () =>
      definition.spiritTypeOptions(ctx)?.map((spirit) => ({ key: spirit, label: t(`companions.spiritType.${spirit}`) })) ??
      null,
    [ctx, definition, t],
  );
  const slotRange = definition.summonSpellKey ? null : definition.castSlotLevelRange(ctx);

  return (
    <>
      {formOptions.length > 1 ? (
        <Combobox
          id={`companion-form-${id}`}
          label={t("companions.chooseForm")}
          value={instance.formKey}
          onChange={(formKey) => dispatch({ type: "SET_TRACKED_CREATURE_FORM", id, formKey })}
          options={formOptions}
          placeholder={t("character.choosePlaceholder")}
        />
      ) : null}

      {spiritOptions ? (
        <Combobox
          id={`companion-spirit-${id}`}
          label={t("companions.chooseSpiritType")}
          value={instance.spiritType ?? null}
          onChange={(spiritType) => {
            if (isSpiritType(spiritType)) {
              dispatch({ type: "SET_TRACKED_CREATURE_SPIRIT_TYPE", id, spiritType });
            }
          }}
          options={spiritOptions}
          placeholder={t("character.choosePlaceholder")}
        />
      ) : null}

      {slotRange ? (
        <div className={styles.slotRow}>
          <label htmlFor={`companion-slot-${id}`}>{t("companions.castSlotLevel")}</label>
          <NumericStepper
            id={`companion-slot-${id}`}
            value={instance.castSlotLevel ?? slotRange.min}
            min={slotRange.min}
            max={slotRange.max}
            decreaseLabel={t("combat.decreaseHp")}
            increaseLabel={t("combat.increaseHp")}
            currentLabel={t("companions.castSlotLevel")}
            onChange={(value) => dispatch({ type: "SET_TRACKED_CREATURE_CAST_SLOT_LEVEL", id, castSlotLevel: value })}
            stepperClassName={styles.slotStepper}
          />
        </div>
      ) : null}
    </>
  );
}

type CreatureStatBlockData = NonNullable<AvailableCreatureSource["statBlock"]>;

/** Hit points, limited-use features and the stat block of a summoned creature. */
function SummonedCreatureStats({
  instance,
  statBlock,
}: {
  instance: AvailableCreatureSource["instance"];
  statBlock: CreatureStatBlockData;
}) {
  const { t } = useLocale();
  const { dispatch } = useCharacter();
  const id = instance.id;
  const hp = trackedCreatureDisplayHp(instance, statBlock.maxHitPoints);
  if (!hp) return null;
  return (
    <>
      <HitPointsBlock
        maxHp={statBlock.maxHitPoints}
        currentHp={hp.current}
        maxHpBonus={0}
        tempMax={instance.temporaryHitPointsMax}
        tempRemaining={instance.temporaryHitPointsRemaining}
        onHpChange={(value) => dispatch({ type: "SET_TRACKED_CREATURE_CURRENT_HP", id, value })}
        onMaxHpBonusApply={() => undefined}
        onMaxHpBonusClear={() => undefined}
        onTempChange={(max, remaining) => dispatch({ type: "SET_TRACKED_CREATURE_TEMP_HP", id, max, remaining })}
      />

      {statBlock.useTrackers.length > 0 ? (
        <ul className={styles.usesList}>
          {statBlock.useTrackers.map((tracker) => (
            <li key={tracker.useKey}>
              <span>{t(tracker.labelKey)}</span>
              <NumericStepper
                id={`companion-use-${id}-${tracker.useKey}`}
                value={instance.featureUses[tracker.useKey] ?? tracker.maxUses}
                min={0}
                max={tracker.maxUses}
                decreaseLabel={t("combat.decreaseHp")}
                increaseLabel={t("combat.increaseHp")}
                currentLabel={t(tracker.labelKey)}
                onChange={(value) =>
                  dispatch({ type: "SET_TRACKED_CREATURE_FEATURE_USE", id, useKey: tracker.useKey, value })
                }
                stepperClassName={styles.useStepper}
              />
            </li>
          ))}
        </ul>
      ) : null}

      <CreatureStatBlock block={statBlock} />
    </>
  );
}

export function CreaturePane({ entry }: CreaturePaneProps) {
  const { t, tEntity } = useLocale();
  const { character, dispatch } = useCharacter();
  const { definition, instance, statBlock } = entry;
  const id = instance.id;
  const ctx = useMemo(() => buildCreatureSourceContext(character), [character]);
  const [castDialogOpen, setCastDialogOpen] = useState(false);
  const summonSpellKey = definition.summonSpellKey;
  const canSummon = useMemo(
    () => companionSummonRequirementsMet(ctx, trackedCreatureRegistry(), instance),
    [ctx, instance],
  );
  const summoned = instance.summoned === true;

  function handleSummonedToggle(nextSummoned: boolean) {
    if (summonSpellKey && nextSummoned) {
      setCastDialogOpen(true);
      return;
    }
    dispatch({ type: "SET_TRACKED_CREATURE_SUMMONED", id, summoned: nextSummoned });
  }

  return (
    <CollapsiblePane
      title={paneTitle(entry, tEntity)}
      summaryActions={
        definition.supportsDismiss && summoned ? <DismissCreatureButton id={id} dismissed={instance.dismissed} /> : null
      }
    >
      <label className={styles.summonedRow}>
        <input
          type="checkbox"
          checked={summoned}
          disabled={!canSummon && !summoned}
          onChange={(event) => handleSummonedToggle(event.target.checked)}
        />
        <span>{t("companions.summoned", undefined, "Summoned")}</span>
      </label>

      {summonSpellKey ? (
        <SummonCastDialog
          id={id}
          summonSpellKey={summonSpellKey}
          open={castDialogOpen}
          onClose={() => setCastDialogOpen(false)}
        />
      ) : null}

      {summoned && instance.dismissed ? <p className={styles.dismissed}>{t("companions.dismissed")}</p> : null}

      <CreatureChoiceControls entry={entry} ctx={ctx} />

      {summoned && statBlock ? <SummonedCreatureStats instance={instance} statBlock={statBlock} /> : null}
    </CollapsiblePane>
  );
}
