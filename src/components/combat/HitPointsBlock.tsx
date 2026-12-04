import { useState } from "react";
import { overviewHitPointsDisplay } from "../../domain/hitPoints";
import { NumericStepper } from "../form/NumericStepper";
import { useLocale } from "../../i18n/LocaleContext";
import { HitPointsAdjustDialog, type HitPointsAdjustMode } from "./HitPointsAdjustDialog";
import styles from "./Combat.module.css";

interface HitPointsBlockProps {
  maxHp: number;
  currentHp: number;
  maxHpBonus: number;
  tempMax: number | null;
  tempRemaining: number | null;
  onHpChange: (displayValue: number) => void;
  onHpBulkChange?: (mode: HitPointsAdjustMode, amount: number) => void;
  onMaxHpBonusApply: (amount: number) => void;
  onMaxHpBonusClear: () => void;
  onTempChange: (max: number | null, remaining?: number | null) => void;
}

/** Resets a pending grant to 0 when the effect it feeds ends. */
function usePendingAmount(effectActive: boolean) {
  const [pending, setPending] = useState(0);
  const [prevActive, setPrevActive] = useState(effectActive);
  if (effectActive !== prevActive) {
    setPrevActive(effectActive);
    if (!effectActive) setPending(0);
  }
  return [pending, setPending] as const;
}

function CurrentHitPointsSection({
  displayCurrent,
  displayMax,
  displayCap,
  tempSuffix,
  onHpChange,
  onHpBulkChange,
}: {
  displayCurrent: number;
  displayMax: number;
  displayCap: number;
  tempSuffix: string;
  onHpChange: (displayValue: number) => void;
  onHpBulkChange?: (mode: HitPointsAdjustMode, amount: number) => void;
}) {
  const { t } = useLocale();
  const [hpAdjustOpen, setHpAdjustOpen] = useState(false);
  return (
    <div className={styles.hpSection}>
      <p className={styles.statLabel}>{t("combat.hitPoints")}</p>
      <NumericStepper
        id="current-hit-points"
        value={displayCurrent}
        max={displayCap}
        decreaseLabel={t("combat.decreaseHp")}
        increaseLabel={t("combat.increaseHp")}
        currentLabel={t("combat.currentHp")}
        onChange={onHpChange}
        controlsClassName={styles.hpControls}
        stepperClassName={styles.combatStepper}
        decreaseDisabled={displayCurrent <= 0}
        suffix={
          <span className={styles.hpMax}>
            / {displayMax}
            {tempSuffix ? <span className={styles.hpTempSuffix}>{tempSuffix}</span> : null}
          </span>
        }
      />
      {onHpBulkChange ? (
        <>
          <button type="button" className={styles.applyTempHpButton} onClick={() => setHpAdjustOpen(true)}>
            {t("combat.hpAdjustOpen")}
          </button>
          <HitPointsAdjustDialog
            open={hpAdjustOpen}
            displayCurrent={displayCurrent}
            displayCap={displayCap}
            onConfirm={(mode, amount) => {
              onHpBulkChange(mode, amount);
              setHpAdjustOpen(false);
            }}
            onCancel={() => setHpAdjustOpen(false)}
          />
        </>
      ) : null}
    </div>
  );
}

/** A stepper for an amount to grant, with a button that applies it once it is above 0. */
function PendingGrantControls({
  id,
  pending,
  onPendingChange,
  onApply,
  labels,
}: {
  id: string;
  pending: number;
  onPendingChange: (value: number) => void;
  onApply: () => void;
  labels: { decrease: string; increase: string; current: string; apply: string };
}) {
  return (
    <div className={styles.tempHpGrantControls}>
      <NumericStepper
        id={id}
        value={pending}
        min={0}
        decreaseLabel={labels.decrease}
        increaseLabel={labels.increase}
        currentLabel={labels.current}
        onChange={onPendingChange}
        controlsClassName={styles.hpControls}
        stepperClassName={`${styles.combatStepper} ${styles.combatStepperTemp}`}
        hideDecrease={pending <= 0}
      />
      <button
        type="button"
        className={`${styles.tempHpAddButton} ${pending > 0 ? styles.tempHpAddButtonReady : ""}`}
        aria-label={labels.apply}
        disabled={pending <= 0}
        onClick={onApply}
      >
        {labels.apply}
      </button>
    </div>
  );
}

function MaxHpBonusSection({
  maxHpBonus,
  onMaxHpBonusApply,
  onMaxHpBonusClear,
}: Pick<HitPointsBlockProps, "maxHpBonus" | "onMaxHpBonusApply" | "onMaxHpBonusClear">) {
  const { t } = useLocale();
  const maxBonusActive = maxHpBonus > 0;
  const [pendingMaxBonus, setPendingMaxBonus] = usePendingAmount(maxBonusActive);
  return (
    <div className={styles.hpSection}>
      <p className={styles.tempHpLabel}>{t("combat.maxHpBonus")}</p>
      {maxBonusActive ? (
        <div className={styles.tempHpGrantControls}>
          <NumericStepper
            id="max-hp-bonus-active"
            value={maxHpBonus}
            min={0}
            decreaseLabel={t("combat.decreaseMaxHpBonus")}
            increaseLabel={t("combat.increaseMaxHpBonus")}
            currentLabel={t("combat.currentMaxHpBonus")}
            onChange={(next) => {
              if (next <= 0) onMaxHpBonusClear();
              else onMaxHpBonusApply(next);
            }}
            controlsClassName={styles.hpControls}
            stepperClassName={`${styles.combatStepper} ${styles.combatStepperTemp}`}
            hideDecrease={maxHpBonus <= 0}
          />
          <button
            type="button"
            className={`${styles.tempHpAddButton} ${styles.tempHpAddButtonReady}`}
            aria-label={t("combat.clearMaxHpBonus")}
            onClick={onMaxHpBonusClear}
          >
            {t("combat.clearMaxHpBonus")}
          </button>
        </div>
      ) : (
        <PendingGrantControls
          id="max-hp-bonus-grant"
          pending={pendingMaxBonus}
          onPendingChange={setPendingMaxBonus}
          onApply={() => {
            if (pendingMaxBonus > 0) onMaxHpBonusApply(pendingMaxBonus);
          }}
          labels={{
            decrease: t("combat.decreaseMaxHpBonusGrant"),
            increase: t("combat.increaseMaxHpBonusGrant"),
            current: t("combat.maxHpBonusGrant"),
            apply: t("combat.applyMaxHpBonus"),
          }}
        />
      )}
    </div>
  );
}

function TempHitPointsSection({
  tempActive,
  tempMax,
  tempCurrent,
  onTempChange,
}: {
  tempActive: boolean;
  tempMax: number | null;
  tempCurrent: number;
  onTempChange: HitPointsBlockProps["onTempChange"];
}) {
  const { t } = useLocale();
  const [pendingGrant, setPendingGrant] = usePendingAmount(tempActive);
  return (
    <div className={styles.hpSection}>
      <p className={styles.tempHpLabel}>{t("combat.tempHitPoints")}</p>
      {tempActive ? (
        <NumericStepper
          id="temp-hit-points"
          value={tempCurrent}
          min={0}
          max={tempMax ?? undefined}
          decreaseLabel={t("combat.decreaseTempHp")}
          increaseLabel={t("combat.increaseTempHp")}
          currentLabel={t("combat.currentTempHp")}
          onChange={(next) => {
            if (next <= 0) onTempChange(null);
            else onTempChange(tempMax, next);
          }}
          controlsClassName={styles.hpControls}
          stepperClassName={`${styles.combatStepper} ${styles.combatStepperTemp}`}
          suffix={<span className={styles.hpMax}>/ {tempMax}</span>}
        />
      ) : (
        <PendingGrantControls
          id="temp-hit-points-grant"
          pending={pendingGrant}
          onPendingChange={setPendingGrant}
          onApply={() => {
            if (pendingGrant > 0) onTempChange(pendingGrant);
          }}
          labels={{
            decrease: t("combat.decreaseTempHpGrant"),
            increase: t("combat.increaseTempHpGrant"),
            current: t("combat.tempHitPointsGrant"),
            apply: t("combat.addTempHitPoints"),
          }}
        />
      )}
    </div>
  );
}

export function HitPointsBlock({
  maxHp,
  currentHp,
  maxHpBonus,
  tempMax,
  tempRemaining,
  onHpChange,
  onHpBulkChange,
  onMaxHpBonusApply,
  onMaxHpBonusClear,
  onTempChange,
}: HitPointsBlockProps) {
  const tempActive = tempMax != null && tempRemaining != null && tempRemaining > 0;
  const hpDisplay = overviewHitPointsDisplay({
    maxHitPoints: maxHp,
    currentHitPoints: currentHp === maxHp ? null : currentHp,
    temporaryHitPointsMax: tempMax,
    temporaryHitPointsRemaining: tempRemaining,
  });
  const displayCurrent = hpDisplay?.current ?? currentHp;
  const displayMax = hpDisplay?.max ?? maxHp;
  const tempGrant = tempActive ? tempRemaining : 0;

  return (
    <div className={`${styles.statCard} ${styles.hpBlock}`}>
      <div className={styles.hpSections}>
        <CurrentHitPointsSection
          displayCurrent={displayCurrent}
          displayMax={displayMax}
          displayCap={displayMax + tempGrant}
          tempSuffix={hpDisplay?.tempSuffix ?? ""}
          onHpChange={onHpChange}
          onHpBulkChange={onHpBulkChange}
        />
        <MaxHpBonusSection
          maxHpBonus={maxHpBonus}
          onMaxHpBonusApply={onMaxHpBonusApply}
          onMaxHpBonusClear={onMaxHpBonusClear}
        />
        <TempHitPointsSection
          tempActive={tempActive}
          tempMax={tempMax}
          tempCurrent={tempRemaining ?? tempMax ?? 0}
          onTempChange={onTempChange}
        />
      </div>
    </div>
  );
}
