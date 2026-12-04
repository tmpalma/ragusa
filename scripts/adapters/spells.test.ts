import { describe, expect, it } from "vitest";
import { buildClassSpellLists } from "./spells.js";

const raw = (key: string, level: number, ...classes: string[]) => ({ key, level, classes: classes.map((k) => ({ key: k })) });

describe("buildClassSpellLists", () => {
  it("buckets spells by level per class, without duplicates, sorted", () => {
    const lists = buildClassSpellLists([
      raw("srd-2024_shield", 1, "srd-2024_testclass"),
      raw("srd-2024_light", 0, "srd-2024_testclass"),
      raw("srd-2024_alarm", 1, "srd-2024_testclass", "srd-2024_testclass"),
      raw("srd-2024_darkness", 2, "srd-2024_testclass"),
      raw("srd-2024_fireball", 3, "srd-2024_testclass"),
      raw("srd-2024_wish", 9, "srd-2024_otherclass"),
    ] as never);
    expect(lists.testclass).toEqual({
      cantrips: ["light"],
      level1: ["alarm", "shield"],
      level2: ["darkness"],
      level3: ["fireball"],
    });
    expect(lists.otherclass).toEqual({ cantrips: [], level1: [], level2: [], level3: [] });
    expect(lists.artificer?.level2).toEqual([]);
  });
});
