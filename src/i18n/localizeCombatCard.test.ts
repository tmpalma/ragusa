import { describe, expect, it } from "vitest";
import { findByKey, FEATS, SPECIES } from "../data";
import type { AbilityId, FeatData } from "../data/types";
import { buildCombatActions, type CombatCard } from "../domain/combatActions";
import { buildSpeciesFeatureActionCards, collectSpeciesFeatureContributions } from "../domain/speciesFeatures";
import { localizeCombatCard, localizeWeaponDamageLine } from "./localizeCombatCard";

const MODIFIERS: Record<AbilityId, number> = { str: 2, dex: 2, con: 0, int: 0, wis: 0, cha: 0 };

const t = (key: string, params?: Record<string, string | number>, fallback?: string) => {
  if (key === "combat.featAbilityCardTitle" && params) {
    return `${params.featName} - ${params.abilityName}`;
  }
  if (key === "combat.speciesFeatureCardTitle" && params) {
    return `${params.speciesName} ${params.speciesFeatureLabel} - ${params.featureName}`;
  }
  if (key === "combat.speciesFeatureLabel") return "Feature";
  return fallback ?? key;
};
const FEAT_NAMES: Record<string, string> = {
  "polearm-master": "Polearm Master",
  telekinetic: "Telekinetic",
  "lordly-resolve": "Lordly Resolve",
  "love-bites": "Love Bites",
  "divination-adept": "Divination Adept",
  sentinel: "Sentinel",
};

function featStub(key: string): FeatData {
  return {
    key,
    name: FEAT_NAMES[key] ?? key,
    category: "General",
    desc: "",
    srd: false,
    book: "XPHB",
  };
}

const tEntity = (catalog: string, key: string, field: string, fallback?: string) => {
  if (catalog === "catalog.feats" && field === "name") {
    return findByKey(FEATS, key)?.name ?? FEAT_NAMES[key] ?? fallback ?? key;
  }
  if (catalog === "catalog.species" && field === "name") {
    return findByKey(SPECIES, key)?.name ?? fallback ?? key;
  }
  return fallback ?? key;
};
const tGlossary = (_category: string, sourceText: string) => sourceText;

function localizedFeatTitle(featKey: string, cardId: string): string {
  const feat = findByKey(FEATS, featKey) ?? featStub(featKey);
  const lists = buildCombatActions({
    proficiencyBonus: 2,
    speciesKey: null,
    weapons: [],
    abilityModifiers: MODIFIERS,
    feats: [feat],
  });
  const card = [...lists.actions, ...lists.bonusActions, ...lists.reactions].find((entry) => entry.id === cardId);
  expect(card).toBeTruthy();
  return localizeCombatCard(card!, t, tEntity, tGlossary).name;
}

describe("localizeCombatCard feat titles", () => {
  it("prefixes single-ability feat combat cards with feat name", () => {
    expect(localizedFeatTitle("polearm-master", "feat-polearm-master-pole-strike")).toBe(
      "Polearm Master - Pole Strike",
    );
    expect(localizedFeatTitle("polearm-master", "feat-polearm-master-reactive-strike")).toBe(
      "Polearm Master - Reactive Strike",
    );
    expect(localizedFeatTitle("telekinetic", "feat-telekinetic-telekinetic-shove")).toBe(
      "Telekinetic - Telekinetic Shove",
    );
    expect(localizedFeatTitle("lordly-resolve", "feat-lordly-resolve-standard-bearer")).toBe(
      "Lordly Resolve - Standard Bearer",
    );
    expect(localizedFeatTitle("love-bites", "feat-love-bites-endearing-pain")).toBe("Love Bites - Endearing Pain");
    expect(localizedFeatTitle("divination-adept", "feat-divination-adept-prescient-intervention")).toBe(
      "Divination Adept - Prescient Intervention",
    );
  });

  it("keeps feat name for multi-option combat cards", () => {
    const sentinel = featStub("sentinel");
    const lists = buildCombatActions({
      proficiencyBonus: 2,
      speciesKey: null,
      weapons: [],
      abilityModifiers: MODIFIERS,
      feats: [sentinel],
    });
    const card = lists.reactions.find((entry) => entry.id === "feat-sentinel-reaction");
    expect(card).toBeTruthy();
    expect(localizeCombatCard(card!, t, tEntity, tGlossary).name).toBe("Sentinel");
  });
});

describe("localizeWeaponDamageLine", () => {
  it("localizes trailing physical damage types", () => {
    const tGlossary = (category: string, source: string) =>
      category === "damageType" && source === "Slashing" ? "Cortante" : source;
    expect(localizeWeaponDamageLine("1d8+3 Slashing", tGlossary)).toBe("1d8+3 Cortante");
  });
});

describe("localizeCombatCard weapon titles", () => {
  it("localizes base weapon name and variant affixes", () => {
    const card = {
      kind: "weapon" as const,
      id: "weapon-test",
      name: "Longsword",
      entityKey: "longsword",
      variantKey: "weapon-plus-1",
      description: "Finesse, Versatile (1d10)",
    };
    const tEntityWithWeapon = (
      catalog: string,
      key: string,
      field: string,
      fallback?: string,
    ) => {
      if (catalog === "catalog.weapons" && key === "longsword" && field === "name") {
        return "Espada longa";
      }
      if (catalog === "catalog.genericVariants" && key === "weapon-plus-1" && field === "namePrefix") {
        return "+1 ";
      }
      return fallback ?? key;
    };
    expect(localizeCombatCard(card, t, tEntityWithWeapon, tGlossary).name).toBe("+1 Espada longa");
  });

  it("localizes damage type in attack meta", () => {
    const card = {
      kind: "weapon" as const,
      id: "weapon-test",
      name: "Longsword",
      entityKey: "longsword",
      description: "",
      attackMeta: { bonus: "+5", damage: "1d8+3 Slashing", ability: "str" as const },
    };
    const tWithMeta = (key: string, params?: Record<string, string | number>, fallback?: string) => {
      if (key === "combat.attackMetaWithAbility" && params) {
        return `${params.bonus} / ${params.damage} (${params.ability})`;
      }
      return fallback ?? key;
    };
    const tGlossaryDamage = (category: string, source: string) =>
      category === "damageType" && source === "Slashing" ? "Cortante" : source;
    expect(localizeCombatCard(card, tWithMeta, tEntity, tGlossaryDamage).meta).toContain("Cortante");
    expect(localizeCombatCard(card, tWithMeta, tEntity, tGlossaryDamage).meta).not.toContain("Slashing");
  });
});

describe("localizeCombatCard species trait titles", () => {
  it("prefixes species action cards with species name", () => {
    const goliath = findByKey(SPECIES, "goliath");
    expect(goliath).toBeTruthy();
    const reactions = buildSpeciesFeatureActionCards({
      speciesData: goliath,
      lineageKey: "stone",
      level: 1,
      contributions: collectSpeciesFeatureContributions(goliath, "stone", 1),
      spellcastingAbility: null,
      formatMeta: () => "",
    }).reaction;
    const card = reactions.find((entry) => entry.traitSlug === "stones-endurance");
    expect(card).toBeTruthy();
    expect(localizeCombatCard(card!, t, tEntity, tGlossary).name).toBe(
      "Goliath Feature - Stone's Endurance",
    );
  });
});

describe("localizeCombatCard by card kind", () => {
  const traceT = (key: string, params?: Record<string, string | number>, fallback?: string) =>
    [key, params ? JSON.stringify(params) : "", fallback ?? ""].join("|");
  const traceEntity = (catalog: string, key: string, field: string, fallback?: string) =>
    [`${catalog}/${key}/${field}`, fallback].filter(Boolean).join("~");
  const traceGlossary = (category: string, text: string) => `${category}:${text}`;
  const traceProse = (text: string) => `<${text}>`;
  const localize = (card: CombatCard) => localizeCombatCard(card, traceT, traceEntity, traceGlossary, traceProse);
  const base = { id: "card", name: "Card Name", description: "Card desc" };

  it("localizes standard actions from their message key", () => {
    expect(
      localize({ ...base, kind: "standard-action", messageKey: "combat.dash", displayMeta: "shown" }),
    ).toMatchInlineSnapshot(`
      {
        "description": "<combat.dash.description||Card desc>",
        "meta": "shown",
        "name": "combat.dash.name||Card Name",
        "offHandMeta": undefined,
      }
    `);
  });

  it("localizes class feature cards, nested and top-level", () => {
    const classCard = { ...base, kind: "class-feature" as const, entityKey: "monk", traitSlug: "flurry" };
    expect(localize(classCard)).toMatchInlineSnapshot(`
      {
        "description": "<catalog.classes/monk.feature.flurry/desc~Card desc>",
        "meta": undefined,
        "name": "combat.classFeatureCardTitle|{"className":"catalog.classes/monk/name~monk","classFeatureLabel":"combat.classFeatureLabel||Class Feature","featureName":"catalog.classes/monk.feature.flurry/name~Card Name"}|catalog.classes/monk/name~monk combat.classFeatureLabel||Class Feature - catalog.classes/monk.feature.flurry/name~Card Name",
        "offHandMeta": undefined,
      }
    `);
    expect(localize({ ...classCard, combatParentName: "Monk's Focus" })).toMatchInlineSnapshot(`
      {
        "description": "<catalog.classes/monk.feature.flurry/desc~Card desc>",
        "meta": undefined,
        "name": "combat.nestedClassFeatureTitle|{"classFeatureName":"Monk's Focus","abilityName":"catalog.classes/monk.feature.flurry/name~Card Name"}|Monk's Focus - catalog.classes/monk.feature.flurry/name~Card Name",
        "offHandMeta": undefined,
      }
    `);
    expect(localize({ ...base, kind: "class-feature" })).toMatchInlineSnapshot(`
      {
        "description": "<Card desc>",
        "meta": undefined,
        "name": "Card Name",
        "offHandMeta": undefined,
      }
    `);
  });

  it("localizes spell cards with save, attack and cantrip damage lines", () => {
    const spellMeta = {
      level: 0,
      school: "Evocation",
      range: "120 feet",
      duration: "Instantaneous",
      components: "V, S",
      concentration: false,
    };
    const spell = { ...base, kind: "spell" as const, entityKey: "fire-bolt" };
    expect(localize({ ...spell, spellMeta: { ...spellMeta, spellAttackBonus: 5, spellDamage: "2d10 Fire" } }))
      .toMatchInlineSnapshot(`
        {
          "description": "",
          "meta": undefined,
          "name": "catalog.spells/fire-bolt/name~Card Name",
          "spellAttackLine": "combat.spellAttackWithDamage|{"bonus":"+5","damage":"2d10 Fire"}|",
          "spellDamageLine": undefined,
          "spellLevelSchool": "spells.cantrip||, spellSchool:Evocation",
          "spellLines": [
            "<combat.spellRange|{"range":"120 feet"}|>",
            "<combat.spellComponents|{"components":"V, S"}|>",
            "<combat.spellDuration|{"duration":"Instantaneous","concentrationMark":""}|>",
          ],
        }
      `);
    expect(localize({ ...spell, spellMeta: { ...spellMeta, spellDamage: "1d8 Radiant", saveAbility: "dex", saveDc: 13 } }))
      .toMatchInlineSnapshot(`
        {
          "description": "",
          "meta": "combat.spellSave|{"ability":"rules.ability.dex||","dc":13}|",
          "name": "catalog.spells/fire-bolt/name~Card Name",
          "spellAttackLine": undefined,
          "spellDamageLine": "1d8 Radiant",
          "spellLevelSchool": "spells.cantrip||, spellSchool:Evocation",
          "spellLines": [
            "<combat.spellRange|{"range":"120 feet"}|>",
            "<combat.spellComponents|{"components":"V, S"}|>",
            "<combat.spellDuration|{"duration":"Instantaneous","concentrationMark":""}|>",
          ],
        }
      `);
    expect(
      localize({ ...spell, spellMeta: { ...spellMeta, level: 2, concentration: true, spellAttackBonus: -1 } }),
    ).toMatchInlineSnapshot(`
      {
        "description": "",
        "meta": undefined,
        "name": "catalog.spells/fire-bolt/name~Card Name",
        "spellAttackLine": "combat.spellAttack|{"bonus":"-1"}|",
        "spellDamageLine": undefined,
        "spellLevelSchool": "spells.spellLevel|{"level":2}|, spellSchool:Evocation",
        "spellLines": [
          "<combat.spellRange|{"range":"120 feet"}|>",
          "<combat.spellComponents|{"components":"V, S"}|>",
          "<combat.spellDuration|{"duration":"Instantaneous","concentrationMark":"spells.concentrationMark||"}|>",
        ],
      }
    `);
    expect(localize(spell)).toMatchInlineSnapshot(`
      {
        "description": "",
        "name": "catalog.spells/fire-bolt/name~Card Name",
      }
    `);
  });

  it("localizes beast attacks, magic item weapons and unknown traits", () => {
    expect(localize({ ...base, kind: "beast-attack", entityKey: "wolf" })).toMatchInlineSnapshot(`
      {
        "description": "<Card desc>",
        "meta": undefined,
        "name": "catalog.beasts/wolf/name: Card Name",
        "offHandMeta": undefined,
      }
    `);
    expect(
      localize({
        ...base,
        kind: "weapon",
        magicItemKey: "javelin-of-lightning",
        description: "Thrown · Mastery: Slow",
        attackMeta: { bonus: "+5", damage: "1d6 Piercing", offHandDamage: "1d6 Piercing" },
      }),
    ).toMatchInlineSnapshot(`
      {
        "description": "<weaponProperty:Thrown, combat.weaponMasteryLine|{"mastery":"weaponProperty:Slow"}|>",
        "meta": "combat.attackMeta|{"bonus":"+5","damage":"1d6 damageType:Piercing"}|",
        "name": "catalog.magicItems/javelin-of-lightning/name~Card Name",
        "offHandMeta": "combat.offHandDamageMeta|{"damage":"1d6 damageType:Piercing"}|",
      }
    `);
    expect(localize({ ...base, kind: "weapon", entityKey: "club", description: "" })).toMatchInlineSnapshot(`
      {
        "description": "<combat.noSpecialProperties||No special properties.>",
        "meta": undefined,
        "name": "catalog.weapons/club/name~Card Name",
        "offHandMeta": undefined,
      }
    `);
    expect(localize({ ...base, kind: "species-trait" })).toMatchInlineSnapshot(`
      {
        "description": "<Card desc>",
        "meta": undefined,
        "name": "Card Name",
        "offHandMeta": undefined,
      }
    `);
  });
});
