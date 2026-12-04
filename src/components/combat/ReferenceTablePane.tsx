import { useLocale } from "../../i18n/LocaleContext";
import { useMeasurementSystem } from "../../platform/measurementSystem";
import { CatalogProse } from "../CatalogProse";
import { CollapsiblePane } from "../CollapsiblePane";
import styles from "./Combat.module.css";

/** A nested pane holding a roll / effect table (Wild Magic Surge and similar feat tables). */
export function ReferenceTablePane({
  title,
  options,
}: {
  title: string;
  options: { key: string; name: string; desc: string }[];
}) {
  const { t } = useLocale();
  const { formatProse } = useMeasurementSystem();
  return (
    <CollapsiblePane title={title} variant="nested">
      <table className={styles.referenceTable}>
        <thead>
          <tr>
            <th>{t("combat.wildMagicSurgeRoll")}</th>
            <th>{t("combat.wildMagicSurgeEffect")}</th>
          </tr>
        </thead>
        <tbody>
          {options.map((option) => (
            <tr key={option.key}>
              <td>{option.name}</td>
              <td>
                <CatalogProse variant="inline">{formatProse(option.desc)}</CatalogProse>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </CollapsiblePane>
  );
}
