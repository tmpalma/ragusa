import type { useLocale } from "../../i18n/LocaleContext";
import { ResourceCounter } from "./ResourceCounter";

type Translate = ReturnType<typeof useLocale>["t"];

/** A use counter with the standard decrease / increase / current labels for `label`. */
export function UsesCounter({
  id,
  label,
  current,
  max,
  onChange,
  t,
}: {
  id: string;
  label: string;
  current: number;
  max: number;
  onChange: (value: number) => void;
  t: Translate;
}) {
  return (
    <ResourceCounter
      id={id}
      label={label}
      current={current}
      max={max}
      decreaseLabel={t("combat.decreaseUses", { feature: label })}
      increaseLabel={t("combat.increaseUses", { feature: label })}
      currentLabel={t("combat.currentUses", { feature: label })}
      onChange={onChange}
    />
  );
}
