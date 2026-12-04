import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  CAST_SLOT_LEVEL_MAX,
  type CastSlotPool,
  type CastSpellAvailabilityInput,
  buildCastConfirmResult,
  buildSpellFreeCastSources,
  castSlotLevelSummary,
  castSpellMinimumLevel,
  defaultCastSlotPool,
  initialCastSlotLevel,
  isCastConfirmEnabled,
  showCastSlotPoolChoice,
  type CompanionSummonPayment,
} from "../../domain/castSpell";
import type { CharacterAction } from "../../state/characterState";

export interface CastSpellConfirmPayload {
  actions: CharacterAction[];
  freeCastSourceId: string | null;
  castAsRitual: boolean;
  slotLevel: number;
  slotPool: CastSlotPool;
  payment: CompanionSummonPayment;
}
import { useLocale } from "../../i18n/LocaleContext";
import { useBackOverlay } from "../../platform/useBackOverlay";
import { NumericStepper } from "../form/NumericStepper";
import confirmStyles from "../confirm/ConfirmDialog.module.css";
import styles from "./CastSpellDialog.module.css";

export interface CastSpellDialogProps {
  open: boolean;
  spellKey: string;
  spellName: string;
  availability: CastSpellAvailabilityInput;
  onConfirm: (payload: CastSpellConfirmPayload) => void;
  onCancel: () => void;
}

type Translate = ReturnType<typeof useLocale>["t"];

/** "Spell slots: x of y · Pact slots: x of y", or a note that no slots exist at this level. */
function castSlotHint(levelSummary: ReturnType<typeof castSlotLevelSummary>, t: Translate): string {
  const parts: string[] = [];
  if (levelSummary.spellSlotsMax > 0) {
    parts.push(
      t(
        "spells.castRemainingSpellSlots",
        { remaining: levelSummary.spellSlotsRemaining, max: levelSummary.spellSlotsMax },
        "Spell slots: {remaining} of {max}",
      ),
    );
  }
  if (levelSummary.pactSlotsMax > 0) {
    parts.push(
      t(
        "spells.castRemainingPactSlots",
        { remaining: levelSummary.pactSlotsRemaining, max: levelSummary.pactSlotsMax },
        "Pact slots: {remaining} of {max}",
      ),
    );
  }
  if (parts.length === 0) {
    parts.push(t("spells.castNoSlotsAtLevel", undefined, "No spell slots at this level."));
  }
  return parts.join(" · ");
}

function FreeCastSourceOption({
  source,
  groupName,
  checked,
  onSelect,
}: {
  source: ReturnType<typeof buildSpellFreeCastSources>[number];
  groupName: string;
  checked: boolean;
  onSelect: () => void;
}) {
  const { t } = useLocale();
  const disabled = source.remaining <= 0;
  const label = disabled
    ? t(
        "spells.castWithoutSlotNoneLeft",
        { source: source.label },
        "Cast without a spell slot ({source}) — none left",
      )
    : t("spells.castWithoutSlot", { source: source.label }, "Cast without a spell slot ({source})");
  return (
    <label className={`${styles.freeCastOption} ${disabled ? styles.freeCastOptionDisabled : ""}`.trim()}>
      <input type="radio" name={groupName} disabled={disabled} checked={checked} onChange={onSelect} />
      <span>{label}</span>
    </label>
  );
}

export function CastSpellDialog({
  open,
  spellKey,
  spellName,
  availability,
  onConfirm,
  onCancel,
}: CastSpellDialogProps) {
  const { t } = useLocale();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const freeCastGroupId = useId();

  const spellMinLevel = castSpellMinimumLevel(spellKey) ?? 1;
  const freeCastSources = useMemo(
    () => buildSpellFreeCastSources(availability),
    [availability],
  );

  const [slotLevel, setSlotLevel] = useState(spellMinLevel);
  const [slotPool, setSlotPool] = useState<CastSlotPool>(() =>
    defaultCastSlotPool(availability, spellMinLevel),
  );
  const [freeCastSourceId, setFreeCastSourceId] = useState<string | null>(null);
  const [castAsRitual, setCastAsRitual] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      const initialLevel = initialCastSlotLevel(spellMinLevel, availability);
      setSlotLevel(initialLevel);
      setSlotPool(defaultCastSlotPool(availability, initialLevel));
      setFreeCastSourceId(null);
      setCastAsRitual(false);
      dialog.showModal();
      return;
    }

    if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, spellMinLevel, availability]);

  // Re-pick the default slot pool when the slot level or availability changes (unless casting for free).
  const [prevPoolInputs, setPrevPoolInputs] = useState({ availability, slotLevel, freeCastSourceId });
  if (
    prevPoolInputs.availability !== availability ||
    prevPoolInputs.slotLevel !== slotLevel ||
    prevPoolInputs.freeCastSourceId !== freeCastSourceId
  ) {
    setPrevPoolInputs({ availability, slotLevel, freeCastSourceId });
    if (!freeCastSourceId) setSlotPool(defaultCastSlotPool(availability, slotLevel));
  }

  useBackOverlay(open, onCancel);

  const usingFreeCast = freeCastSourceId != null;
  const usingNonSlotCast = usingFreeCast || castAsRitual;
  const levelSummary = castSlotLevelSummary(availability, usingNonSlotCast ? spellMinLevel : slotLevel);
  const poolChoiceVisible = !usingNonSlotCast && showCastSlotPoolChoice(availability, slotLevel);
  const showCastPaymentChoices = availability.canCastAsRitual || freeCastSources.length > 0;
  const confirmEnabled = isCastConfirmEnabled({
    freeCastSourceId,
    castAsRitual,
    slotLevel: usingNonSlotCast ? spellMinLevel : slotLevel,
    slotPool,
    input: availability,
  });

  const slotHint = castSlotHint(levelSummary, t);

  function handleCancel() {
    onCancel();
  }

  function handleConfirm() {
    if (!confirmEnabled) return;
    const resolvedLevel = usingNonSlotCast ? spellMinLevel : slotLevel;
    const result = buildCastConfirmResult({
      freeCastSourceId,
      castAsRitual,
      slotLevel: resolvedLevel,
      slotPool,
      input: availability,
    });
    if (!result) return;
    onConfirm({
      actions: result.actions,
      freeCastSourceId,
      castAsRitual,
      slotLevel: resolvedLevel,
      slotPool,
      payment: result.payment,
    });
  }

  return (
    <dialog
      ref={dialogRef}
      className={confirmStyles.dialog}
      onCancel={handleCancel}
      onClose={handleCancel}
      aria-labelledby="cast-spell-dialog-title"
    >
      <div className={confirmStyles.content}>
        <h2 id="cast-spell-dialog-title" className={styles.title}>
          {t("spells.castDialogTitle", { spell: spellName }, "Cast {spell}")}
        </h2>

        <div className={styles.field}>
          <p className={styles.fieldLabel}>
            {t("spells.castSlotLevel", undefined, "Slot level")}
          </p>
          <NumericStepper
            id="cast-spell-slot-level"
            value={usingNonSlotCast ? spellMinLevel : slotLevel}
            min={spellMinLevel}
            max={CAST_SLOT_LEVEL_MAX}
            disabled={usingNonSlotCast}
            decreaseLabel={t("spells.castDecreaseSlotLevel", undefined, "Decrease slot level")}
            increaseLabel={t("spells.castIncreaseSlotLevel", undefined, "Increase slot level")}
            currentLabel={t("spells.castCurrentSlotLevel", undefined, "Spell slot level")}
            onChange={(value) => setSlotLevel(value)}
          />
          <p className={styles.slotHint}>{slotHint}</p>
        </div>

        {poolChoiceVisible ? (
          <div className={styles.poolRow} role="radiogroup" aria-label={t("spells.castPoolChoice", undefined, "Spend")}>
            <p className={styles.fieldLabel}>{t("spells.castPoolChoice", undefined, "Spend")}</p>
            <label className={styles.poolOption}>
              <input
                type="radio"
                name="cast-slot-pool"
                value="spell"
                checked={slotPool === "spell"}
                onChange={() => setSlotPool("spell")}
              />
              <span>{t("spells.castPoolSpellSlot", undefined, "Spell slot")}</span>
            </label>
            <label className={styles.poolOption}>
              <input
                type="radio"
                name="cast-slot-pool"
                value="pact"
                checked={slotPool === "pact"}
                onChange={() => setSlotPool("pact")}
              />
              <span>{t("spells.castPoolPactSlot", undefined, "Pact slot")}</span>
            </label>
          </div>
        ) : null}

        {showCastPaymentChoices ? (
          <div className={styles.field}>
            <p className={styles.fieldLabel}>
              {freeCastSources.length > 0
                ? t("spells.castWithoutSlotHeading", undefined, "Free cast")
                : t("spells.castRitualHeading", undefined, "Ritual casting")}
            </p>
            <div className={styles.freeCastList} role="radiogroup" aria-labelledby="cast-spell-dialog-title">
              <label className={styles.freeCastOption}>
                <input
                  type="radio"
                  name={freeCastGroupId}
                  checked={freeCastSourceId === null && !castAsRitual}
                  onChange={() => {
                    setFreeCastSourceId(null);
                    setCastAsRitual(false);
                  }}
                />
                <span>{t("spells.castWithSpellSlot", undefined, "Use a spell slot")}</span>
              </label>
              {availability.canCastAsRitual ? (
                <label className={styles.freeCastOption}>
                  <input
                    type="radio"
                    name={freeCastGroupId}
                    checked={castAsRitual}
                    onChange={() => {
                      setCastAsRitual(true);
                      setFreeCastSourceId(null);
                    }}
                  />
                  <span>
                    {t(
                      "spells.castAsRitual",
                      undefined,
                      "Cast as ritual (no spell slot)",
                    )}
                  </span>
                </label>
              ) : null}
              {freeCastSources.map((source) => (
                <FreeCastSourceOption
                  key={source.id}
                  source={source}
                  groupName={freeCastGroupId}
                  checked={freeCastSourceId === source.id}
                  onSelect={() => {
                    setFreeCastSourceId(source.id);
                    setCastAsRitual(false);
                  }}
                />
              ))}
            </div>
          </div>
        ) : null}

        <div className={confirmStyles.actions}>
          <button type="button" className={confirmStyles.buttonSecondary} onClick={handleCancel}>
            {t("spells.castCancel", undefined, "Cancel")}
          </button>
          <button
            type="button"
            className={confirmStyles.button}
            disabled={!confirmEnabled}
            onClick={handleConfirm}
          >
            {t("spells.cast", undefined, "Cast")}
          </button>
        </div>
      </div>
    </dialog>
  );
}