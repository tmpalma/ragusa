import { useMemo, useState } from "react";
import {
  containerFillSummary,
  contentsRefsInContainer,
  eligibleStorableRefsForContainer,
  parseStorableItemRef,
} from "../../domain/itemContainers";
import { storableItemLabel } from "./storableItemLabel";
import { useLocale } from "../../i18n/LocaleContext";
import { useMeasurementSystem } from "../../platform/measurementSystem";
import { useCharacter } from "../../state/CharacterContext";
import { Combobox } from "../form/Combobox";
import { sortComboboxOptionsByLabel } from "../form/comboboxOptions";
import combatStyles from "../combat/Combat.module.css";
import styles from "./Equipment.module.css";

export function ContainerContentsPanel({ containerKey }: { containerKey: string }) {
  const { character, dispatch } = useCharacter();
  const { t, tEntity, locale } = useLocale();
  const { formatMass, formatVolume } = useMeasurementSystem();
  const [pick, setPick] = useState<string | null>(null);
  const fill = useMemo(() => containerFillSummary(character, containerKey), [character, containerKey]);
  const contents = useMemo(() => contentsRefsInContainer(character, containerKey), [character, containerKey]);
  const addOptions = useMemo(
    () =>
      sortComboboxOptionsByLabel(
        eligibleStorableRefsForContainer(character, containerKey).map((ref) => ({
          key: ref,
          label: storableItemLabel(ref, tEntity, character),
        })),
        locale,
      ),
    [character, containerKey, locale, tEntity],
  );

  if (!fill) return null;

  return (
    <div className={styles.containerPanel}>
      <h5>{t("equipment.containerCapacity")}</h5>
      {fill.weightCapacityLb != null ? (
        <p className={combatStyles.spellMetaLine}>
          {t("equipment.containerCapacityWeight", {
            used: formatMass(fill.weightUsedLb),
            max: formatMass(fill.weightCapacityLb),
          })}
          {fill.weightOverflow ? ` — ${t("equipment.containerOverflow")}` : ""}
        </p>
      ) : null}
      {fill.volumeCapacityCuFt != null && !fill.countOnly ? (
        <p className={combatStyles.spellMetaLine}>
          {t("equipment.containerCapacityVolume", {
            used: formatVolume(fill.volumeUsedCuFt),
            max: formatVolume(fill.volumeCapacityCuFt),
          })}
          {fill.volumeOverflow ? ` — ${t("equipment.containerOverflow")}` : ""}
        </p>
      ) : null}
      {fill.slotFills.map((slot) => (
        <p key={slot.ruleIndex} className={combatStyles.spellMetaLine}>
          {t("equipment.containerCapacityCount", { used: slot.used, max: slot.max })}
        </p>
      ))}

      <h5>{t("equipment.containerContents")}</h5>
      {contents.length === 0 ? <p className={styles.hint}>—</p> : null}
      <ul className={styles.containerContentsList}>
        {contents.map((ref) => (
          <li key={ref}>
            {storableItemLabel(ref, tEntity, character)}
            <button
              type="button"
              className={styles.button}
              onClick={() => dispatch({ type: "SET_ITEM_STORED_IN", itemRef: ref, containerKey: null })}
            >
              {t("equipment.containerRemoveItem")}
            </button>
          </li>
        ))}
      </ul>

      <div className={styles.gearPickerToolbar}>
        <Combobox
          id={`container-add-${containerKey}`}
          label={t("equipment.containerAddItem")}
          options={addOptions}
          value={pick}
          onChange={setPick}
        />
        <button
          type="button"
          className={styles.button}
          disabled={!pick}
          onClick={() => {
            if (!pick || !parseStorableItemRef(pick)) return;
            dispatch({ type: "SET_ITEM_STORED_IN", itemRef: pick, containerKey });
            setPick(null);
          }}
        >
          {t("equipment.containerAddItem")}
        </button>
      </div>
    </div>
  );
}