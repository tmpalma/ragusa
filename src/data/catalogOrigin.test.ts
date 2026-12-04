import { describe, expect, it } from "vitest";
import { ARTIFICER_PLANS } from "./artificerPlanCatalog";
import {
  ALIGNMENTS,
  BACKGROUNDS,
  BEASTS,
  CONDITIONS,
  BOOKS,
  CLASSES,
  DEITIES,
  FEATS,
  GENERIC_VARIANTS,
  SPECIES,
  SPELLS,
  SUBCLASSES,
  ARMOR,
  WEAPONS,
} from "./index";
import type { BookData, CatalogSource } from "./types";
import type { CatalogPayload } from "../catalog/types";
import { installCatalog } from "../catalog/installCatalog";
import { buildFixtureCatalogPayload } from "../testSupport/buildFixtureCatalogPayload";
import { compareCodeUnits } from "../domain/compareStrings";

function assertCatalogSource(entity: CatalogSource & { key: string }, label: string, bookKeys: Set<string>) {
  expect(typeof entity.srd, `${label} ${entity.key} srd`).toBe("boolean");
  expect(bookKeys.has(entity.book), `${label} ${entity.key} book ${entity.book}`).toBe(true);
}

describe("catalog origin metadata", () => {
  it("defines ruleset for every book", () => {
    for (const book of BOOKS) {
      expect(["2014", "2024"]).toContain(book.ruleset);
    }
  });

  it("keeps srd and book on every selectable catalog row after install", () => {
    const probeBook: BookData = { key: "TEST", name: "Test Book", ruleset: "2024" };
    let toggle = false;
    const probe = <T,>(kind: string): T[] => {
      toggle = !toggle;
      return [{ key: `origin-probe-${kind}`, name: kind, srd: toggle, book: probeBook.key } as T];
    };
    const fixture = buildFixtureCatalogPayload();
    const payload: CatalogPayload = {
      ...fixture,
      books: [probeBook],
      spells: probe("spell"),
      feats: probe("feat"),
      species: probe("species"),
      classes: probe("class"),
      subclasses: probe("subclass"),
      backgrounds: probe("background"),
      beasts: probe("beast"),
      conditions: probe("condition"),
      weapons: probe("weapon"),
      armor: probe("armor"),
      alignments: probe("alignment"),
      deities: probe("deity"),
      genericVariants: probe("genericVariant"),
    };

    try {
      installCatalog(payload);
      const installed: [string, readonly (CatalogSource & { key: string })[], readonly CatalogSource[]][] = [
        ["spell", SPELLS, payload.spells],
        ["feat", FEATS, payload.feats],
        ["species", SPECIES, payload.species],
        ["class", CLASSES, payload.classes],
        ["subclass", SUBCLASSES, payload.subclasses],
        ["background", BACKGROUNDS, payload.backgrounds],
        ["beast", BEASTS, payload.beasts],
        ["condition", CONDITIONS, payload.conditions],
        ["weapon", WEAPONS, payload.weapons],
        ["armor", ARMOR, payload.armor],
        ["alignment", ALIGNMENTS, payload.alignments],
        ["deity", DEITIES, payload.deities],
        ["genericVariant", GENERIC_VARIANTS, payload.genericVariants],
      ];
      const bookKeys = new Set(BOOKS.map((book) => book.key));
      for (const [label, rows, source] of installed) {
        expect(rows, label).toHaveLength(1);
        const [row] = rows;
        expect(row, label).toMatchObject({ key: `origin-probe-${label}`, srd: source[0].srd, book: "TEST" });
        assertCatalogSource(row, label, bookKeys);
      }
    } finally {
      installCatalog(fixture);
    }
  });

  it("stamps srd and book on every artificer plan", () => {
    for (const plan of ARTIFICER_PLANS) {
      expect(typeof plan.srd, `artificerPlan ${plan.key} srd`).toBe("boolean");
      expect(plan.book.length, `artificerPlan ${plan.key} book`).toBeGreaterThan(0);
    }
  });

  it("includes representative origin fixtures", () => {
    expect(CLASSES.find((cls) => cls.key === "wizard")).toMatchObject({ srd: true, book: "XPHB" });
    expect(SPECIES.find((species) => species.key === "human")).toMatchObject({ srd: true, book: "XPHB" });
    expect(SUBCLASSES.find((subclass) => subclass.key === "life-domain")).toMatchObject({ srd: true, book: "XPHB" });
    expect(SUBCLASSES.find((subclass) => subclass.key === "college-of-lore")).toMatchObject({
      srd: true,
      book: "XPHB",
    });
    expect(BEASTS[0]).toMatchObject({ srd: true, book: "XMM" });
    expect(BACKGROUNDS.find((bg) => bg.key === "acolyte")).toMatchObject({ srd: true, book: "XPHB" });
    expect(DEITIES.some((deity) => deity.srd && deity.book === "PHB")).toBe(true);
    expect(DEITIES.some((deity) => deity.srd && deity.book === "FRHoF")).toBe(true);
    expect(BOOKS.find((book) => book.key === "XPHB")?.name).toBe("Player's Handbook (2024)");
    expect(GENERIC_VARIANTS.find((variant) => variant.key === "weapon-plus-1")).toMatchObject({
      srd: true,
      book: "XDMG",
    });
    expect(GENERIC_VARIANTS.find((variant) => variant.key === "armor-plus-1")).toMatchObject({
      srd: true,
      book: "XDMG",
      appliesTo: "armor",
    });
    expect(GENERIC_VARIANTS.find((variant) => variant.key === "ammunition-plus-1")).toMatchObject({
      srd: true,
      book: "XDMG",
      appliesTo: "ammunition",
    });
  });

  it("uses unique deity keys", () => {
    const keys = DEITIES.map((deity) => deity.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("seeds 2014 and 2024 book metadata without 2014 content", () => {
    const byKey = Object.fromEntries(BOOKS.map((book: BookData) => [book.key, book])) as Record<string, BookData>;
    expect(byKey.PHB.ruleset).toBe("2014");
    expect(byKey.XPHB.ruleset).toBe("2024");
    expect(byKey.XDMG.ruleset).toBe("2024");
    expect(byKey.XMM.ruleset).toBe("2024");
    expect(byKey.FRHoF.ruleset).toBe("2024");
    expect(Object.keys(byKey).sort(compareCodeUnits)).toEqual(["FRHoF", "PHB", "XDMG", "XMM", "XPHB"]);
  });
});
