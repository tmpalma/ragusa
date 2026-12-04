import { bardicInspirationDieSides, type ClassFeatureUseTracker } from "../../domain/classFeatures";
import { usesPerRestLabelKey } from "../../domain/combatUseTrackers";
import type { FeatUseTracker } from "../../domain/featEffects";
import type { useLocale } from "../../i18n/LocaleContext";

export function featUseTrackerLabel(
  tracker: Pick<FeatUseTracker, "featKey" | "labelKey">,
  t: ReturnType<typeof useLocale>["t"],
  tEntity: ReturnType<typeof useLocale>["tEntity"],
): string {
  return tracker.labelKey
    ? t(tracker.labelKey)
    : tEntity("catalog.feats", tracker.featKey, "name", tracker.featKey);
}

export function classFeatureUseTrackerLabel(
  tracker: Pick<ClassFeatureUseTracker, "classKey" | "featureKey" | "catalogEntityKey" | "name">,
  level: number,
  t: ReturnType<typeof useLocale>["t"],
  tEntity: ReturnType<typeof useLocale>["tEntity"],
): string {
  if (tracker.featureKey === "combat-superiority") {
    return t("combat.superiorityDice");
  }
  const name = tEntity("catalog.classes", tracker.catalogEntityKey, "name", tracker.name);
  if (tracker.classKey === "bard" && tracker.featureKey === "bardic-inspiration") {
    return t("combat.featureTrackerWithDie", {
      name,
      die: `d${bardicInspirationDieSides(level)}`,
    });
  }
  return name;
}

export function embeddedUsesLabel(
  restRecovery: ClassFeatureUseTracker["restRecovery"] | FeatUseTracker["restRecovery"] | undefined,
  t: ReturnType<typeof useLocale>["t"],
): string {
  return t(usesPerRestLabelKey(restRecovery));
}

export function embeddedClassFeatureUsesLabel(
  tracker: ClassFeatureUseTracker,
  level: number,
  t: ReturnType<typeof useLocale>["t"],
): string {
  if (tracker.classKey === "bard" && tracker.featureKey === "bardic-inspiration") {
    return t("combat.featureTrackerWithDie", {
      name: t("combat.usesPerLongRest"),
      die: `d${bardicInspirationDieSides(level)}`,
    });
  }
  return embeddedUsesLabel(tracker.restRecovery, t);
}
