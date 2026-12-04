import { describe, expect, it } from "vitest";
import type { ClassFeatureUseTracker } from "../../domain/classFeatures";
import {
  classFeatureUseTrackerLabel,
  embeddedClassFeatureUsesLabel,
  embeddedUsesLabel,
  featUseTrackerLabel,
} from "./combatTrackerLabels";

const t = ((key: string, params?: Record<string, string | number>) =>
  params ? `${key}(${JSON.stringify(params)})` : key) as Parameters<typeof embeddedUsesLabel>[1];
const tEntity = ((namespace: string, key: string, field: string, fallback: string) =>
  `${namespace}:${key}:${field}:${fallback}`) as Parameters<typeof featUseTrackerLabel>[2];

function classTracker(overrides: Partial<ClassFeatureUseTracker>): ClassFeatureUseTracker {
  return {
    classKey: "fighter",
    featureKey: "second-wind",
    catalogEntityKey: "fighter.second-wind",
    name: "Second Wind",
    ...overrides,
  } as ClassFeatureUseTracker;
}

describe("combat tracker labels", () => {
  it("labels feat trackers by label key, falling back to the feat name", () => {
    expect(featUseTrackerLabel({ featKey: "lucky", labelKey: "combat.luckPoints" }, t, tEntity)).toBe(
      "combat.luckPoints",
    );
    expect(featUseTrackerLabel({ featKey: "lucky" }, t, tEntity)).toBe("catalog.feats:lucky:name:lucky");
  });

  it("labels class trackers, with special cases for superiority dice and Bardic Inspiration", () => {
    expect(classFeatureUseTrackerLabel(classTracker({}), 3, t, tEntity)).toBe(
      "catalog.classes:fighter.second-wind:name:Second Wind",
    );
    expect(classFeatureUseTrackerLabel(classTracker({ featureKey: "combat-superiority" }), 3, t, tEntity)).toBe(
      "combat.superiorityDice",
    );
    expect(
      classFeatureUseTrackerLabel(
        classTracker({ classKey: "bard", featureKey: "bardic-inspiration", catalogEntityKey: "bard.bi", name: "BI" }),
        5,
        t,
        tEntity,
      ),
    ).toBe('combat.featureTrackerWithDie({"name":"catalog.classes:bard.bi:name:BI","die":"d8"})');
  });

  it("labels embedded counters by rest recovery", () => {
    expect(embeddedUsesLabel("short", t)).toBe("combat.usesPerShortRest");
    expect(embeddedUsesLabel(undefined, t)).toBe("combat.usesPerLongRest");
    expect(embeddedClassFeatureUsesLabel(classTracker({ restRecovery: "short" }), 1, t)).toBe(
      "combat.usesPerShortRest",
    );
    expect(
      embeddedClassFeatureUsesLabel(classTracker({ classKey: "bard", featureKey: "bardic-inspiration" }), 1, t),
    ).toBe('combat.featureTrackerWithDie({"name":"combat.usesPerLongRest","die":"d6"})');
  });
});
