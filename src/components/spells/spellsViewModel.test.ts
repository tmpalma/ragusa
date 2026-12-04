import { describe, expect, it } from "vitest";
import type { ResolvedClassLevel } from "../../domain/classLevels";
import type { CharacterSpellEntry, GrantedSpellEntry } from "../../domain/spellSelection";
import { INITIAL_CHARACTER, type Character } from "../../state/characterState";
import {
  groupSpellEntriesByLevel,
  mergeGrantedSpellsByClass,
  removeSpellEntryAction,
  removeSpellPickAction,
} from "./spellsViewModel";

const multiclassLevels: ResolvedClassLevel[] = [
  { classKey: "wizard", classLevel: 3 },
  { classKey: "cleric", classLevel: 2 },
];

function character(overrides: Partial<Character>): Character {
  return { ...structuredClone(INITIAL_CHARACTER), ...overrides };
}

function entry(overrides: Partial<CharacterSpellEntry> & { spellKey: string }): CharacterSpellEntry {
  return { locked: false, source: "pick", ...overrides };
}

describe("mergeGrantedSpellsByClass", () => {
  it("keeps the first entry for a spell granted by several classes", () => {
    const granted: Record<string, GrantedSpellEntry[]> = {
      wizard: [
        { spellKey: "alarm", locked: true, source: "classFeature" },
        { spellKey: "aid", locked: true, source: "classFeature" },
      ],
      cleric: [
        { spellKey: "aid", locked: false, source: "feat", featKey: "magic-initiate" },
        { spellKey: "acid-splash", locked: true, source: "species" },
      ],
    };
    const merged = mergeGrantedSpellsByClass(multiclassLevels, ({ classKey }) => granted[classKey]);
    expect(merged.map((spell) => [spell.spellKey, spell.source])).toEqual([
      ["alarm", "classFeature"],
      ["aid", "classFeature"],
      ["acid-splash", "species"],
    ]);
  });
});

describe("groupSpellEntriesByLevel", () => {
  it("buckets entries by spell level in ascending order, keeping entry order within a level", () => {
    const grouped = groupSpellEntriesByLevel([
      entry({ spellKey: "aid" }),
      entry({ spellKey: "alarm" }),
      entry({ spellKey: "acid-splash" }),
      entry({ spellKey: "acid-arrow" }),
      entry({ spellKey: "not-a-spell" }),
    ]);
    expect(grouped.map(([level, entries]) => [level, entries.map((spell) => spell.spellKey)])).toEqual([
      [0, ["acid-splash", "not-a-spell"]],
      [1, ["alarm"]],
      [2, ["aid", "acid-arrow"]],
    ]);
  });
});

describe("removeSpellPickAction", () => {
  const multiclass = character({
    classKey: "wizard",
    cantripPicksByClass: { wizard: ["fire-bolt"], cleric: ["sacred-flame"] },
    spellPicksByClass: { wizard: ["alarm"], cleric: ["bless"] },
    spellPicks: ["aid"],
  });

  it("removes single-class picks without checking ownership", () => {
    const single = character({ classKey: "wizard" });
    expect(removeSpellPickAction(single, [], false, "cantrip", "x")).toEqual({
      type: "REMOVE_CANTRIP_PICK",
      spellKey: "x",
    });
    expect(removeSpellPickAction(single, [], false, "spell", "x")).toEqual({
      type: "REMOVE_SPELL_PICK",
      spellKey: "x",
    });
  });

  it("removes a multiclass cantrip from the class that picked it", () => {
    expect(removeSpellPickAction(multiclass, multiclassLevels, true, "cantrip", "sacred-flame")).toEqual({
      type: "REMOVE_CLASS_CANTRIP_PICK",
      classKey: "cleric",
      spellKey: "sacred-flame",
    });
    expect(removeSpellPickAction(multiclass, multiclassLevels, true, "cantrip", "light")).toBeNull();
  });

  it("removes a multiclass spell from its class, then from the legacy pick list", () => {
    expect(removeSpellPickAction(multiclass, multiclassLevels, true, "spell", "bless")).toEqual({
      type: "REMOVE_CLASS_SPELL_PICK",
      classKey: "cleric",
      spellKey: "bless",
    });
    expect(removeSpellPickAction(multiclass, multiclassLevels, true, "spell", "aid")).toEqual({
      type: "REMOVE_SPELL_PICK",
      spellKey: "aid",
    });
    expect(removeSpellPickAction(multiclass, multiclassLevels, true, "spell", "shield")).toBeNull();
  });
});

describe("removeSpellEntryAction", () => {
  const withFeaturePicks = character({
    classKey: "cleric",
    classFeatureSpellPicks: { "thaumaturge": { cantrips: ["light", "guidance"], rituals: ["alarm"] } },
  });

  it("removes always-prepared picks", () => {
    expect(
      removeSpellEntryAction(withFeaturePicks, [], false, entry({ spellKey: "aid", source: "alwaysPrepared" })),
    ).toEqual({ type: "REMOVE_ALWAYS_PREPARED_SPELL_PICK", spellKey: "aid" });
  });

  it("clears the matching class feature spell pick slot", () => {
    expect(
      removeSpellEntryAction(
        withFeaturePicks,
        [],
        false,
        entry({ spellKey: "guidance", classFeatureSpellPick: { featureKey: "thaumaturge", kind: "cantrip" } }),
      ),
    ).toEqual({
      type: "SET_CLASS_FEATURE_SPELL_PICK",
      featureKey: "thaumaturge",
      kind: "cantrip",
      index: 1,
      spellKey: null,
    });
    expect(
      removeSpellEntryAction(
        withFeaturePicks,
        [],
        false,
        entry({ spellKey: "guidance", classFeatureSpellPick: { featureKey: "thaumaturge", kind: "ritual" } }),
      ),
    ).toBeNull();
    expect(
      removeSpellEntryAction(
        withFeaturePicks,
        [],
        false,
        entry({ spellKey: "guidance", classFeatureSpellPick: { featureKey: "missing", kind: "cantrip" } }),
      ),
    ).toBeNull();
  });

  it("falls back to the pick kind, and ignores entries without one", () => {
    expect(
      removeSpellEntryAction(withFeaturePicks, [], false, entry({ spellKey: "bless", pickKind: "spell" })),
    ).toEqual({ type: "REMOVE_SPELL_PICK", spellKey: "bless" });
    expect(
      removeSpellEntryAction(withFeaturePicks, [], false, entry({ spellKey: "bless", source: "species" })),
    ).toBeNull();
  });
});
