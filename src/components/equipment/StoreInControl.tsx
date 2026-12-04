import { useMemo } from "react";
import { ownedContainers } from "../../domain/itemContainers";
import { resolveEquipmentPick } from "../../domain/equipmentPicks";
import { useLocale } from "../../i18n/LocaleContext";
import { useCharacter } from "../../state/CharacterContext";
import styles from "./Equipment.module.css";

export function StoreInControl({
  itemRef,
  storedIn,
  id,
}: {
  itemRef: string;
  storedIn?: string;
  id: string;
}) {
  const { character, dispatch } = useCharacter();
  const { t, tEntity } = useLocale();
  const containers = useMemo(() => ownedContainers(character), [character]);

  function containerLabel(key: string): string {
    const resolved = resolveEquipmentPick(key);
    if (!resolved || resolved.kind === "homebrew") return key;
    const prefix = resolved.kind === "gear" ? "catalog.adventuringGear" : "catalog.magicItems";
    return tEntity(prefix, key, "name", resolved.item.name);
  }

  const value = storedIn ?? "";

  return (
    <div className={styles.storeInControl}>
      <label htmlFor={id}>{t("equipment.storeIn")}</label>
      <select
        id={id}
        className={styles.storeInSelect}
        value={value}
        onChange={(event) => {
          const next = event.target.value;
          dispatch({
            type: "SET_ITEM_STORED_IN",
            itemRef,
            containerKey: next.length > 0 ? next : null,
          });
        }}
      >
        <option value="">{t("equipment.carriedLoose")}</option>
        {containers.map((container) => (
          <option key={container.key} value={container.key}>
            {containerLabel(container.key)}
            {container.quantity > 1 ? ` ×${container.quantity}` : ""}
          </option>
        ))}
      </select>
    </div>
  );
}