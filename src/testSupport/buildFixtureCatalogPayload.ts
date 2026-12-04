import { ARMOR_STATS, WEAPON_STATS } from "../../catalog-source/equipmentStats.js";
import { SPECIES_FEATURE_CATALOG } from "../../catalog-source/speciesFeatureCatalog.js";
import { AMMUNITION_STATS } from "../../catalog-source/ammunitionStats.data.js";
import { TOOL_STATS } from "../../catalog-source/toolStats.data.js";
import { WEAPON_MASTERY_DESCRIPTIONS } from "../../scripts/adapters/weaponMasteryDescriptions.js";
import type { CatalogPayload, CatalogStringRow } from "../catalog/types.js";
import type {
  AdventuringGearData,
  AlignmentData,
  ArmorData,
  BackgroundData,
  BeastFormData,
  BookData,
  ClassData,
  ClassSpellList,
  ConditionData,
  DeityData,
  FeatData,
  GenericVariantData,
  LanguageData,
  MagicItemData,
  SpeciesData,
  SpellData,
  SubclassData,
  WeaponData,
  WeaponMasteryProperty,
} from "../data/types.js";
import adventuringGearJson from "../data/__fixtures__/adventuringGear.json";
import alignmentsJson from "../data/__fixtures__/alignments.json";
import armorJson from "../data/__fixtures__/armor.json";
import backgroundsJson from "../data/__fixtures__/backgrounds.json";
import beastsJson from "../data/__fixtures__/beasts.json";
import booksJson from "../data/__fixtures__/books.json";
import classSpellListsJson from "../data/__fixtures__/classSpellLists.json";
import classesJson from "../data/__fixtures__/classes.json";
import conditionsJson from "../data/__fixtures__/conditions.json";
import deitiesJson from "../data/__fixtures__/deities.json";
import featsJson from "../data/__fixtures__/feats.json";
import genericVariantsJson from "../data/__fixtures__/genericVariants.json";
import languagesJson from "../data/__fixtures__/languages.json";
import magicItemsJson from "../data/__fixtures__/magicItems.json";
import speciesJson from "../data/__fixtures__/species.json";
import spellsJson from "../data/__fixtures__/spells.json";
import subclassesJson from "../data/__fixtures__/subclasses.json";
import weaponsJson from "../data/__fixtures__/weapons.json";
import uiStringsFixture from "./uiStrings.fixture.json";

function withSpeciesFeatures(
  species: Omit<SpeciesData, "features" | "choice" | "hasSizeChoice" | "size"> &
    Partial<Pick<SpeciesData, "features" | "choice" | "hasSizeChoice" | "size">>,
): SpeciesData {
  const catalog = SPECIES_FEATURE_CATALOG[species.key];
  const choice = catalog?.choice || species.choice;
  const size = catalog?.size || species.size;
  return {
    ...species,
    features: catalog?.features ?? species.features ?? [],
    ...(choice ? { choice } : {}),
    ...(catalog?.hasSizeChoice || species.hasSizeChoice ? { hasSizeChoice: true } : {}),
    ...(size ? { size } : {}),
  };
}

function withWeaponStats(weapon: Omit<WeaponData, "weightLb" | "cost">): WeaponData {
  const stats = WEAPON_STATS[weapon.key];
  if (!stats) throw new Error(`Missing equipment stats for weapon: ${weapon.key}`);
  return { ...weapon, ...stats };
}

function withArmorStats(armor: Omit<ArmorData, "weightLb" | "cost">): ArmorData {
  const stats = ARMOR_STATS[armor.key];
  if (!stats) throw new Error(`Missing equipment stats for armor: ${armor.key}`);
  return { ...armor, ...stats };
}

function addString(
  rows: CatalogStringRow[],
  entityType: string,
  entityKey: string,
  field: string,
  text: string | undefined,
) {
  if (text === undefined) return;
  rows.push({ entity_type: entityType, entity_key: entityKey, field, locale: "en", text });
}

function addNameStrings(
  rows: CatalogStringRow[],
  entityType: string,
  entities: readonly { key: string; name: string }[],
) {
  for (const entity of entities) {
    addString(rows, entityType, entity.key, "name", entity.name);
  }
}

function englishCatalogStrings(payload: Omit<CatalogPayload, "catalogStrings">): CatalogStringRow[] {
  const rows: CatalogStringRow[] = [];
  addNameStrings(rows, "species", payload.species);
  addNameStrings(rows, "classes", payload.classes);
  addNameStrings(rows, "backgrounds", payload.backgrounds);
  addNameStrings(rows, "feats", payload.feats);
  for (const variant of payload.genericVariants ?? []) {
    addString(rows, "genericVariants", variant.key, "name", variant.name);
    addString(rows, "genericVariants", variant.key, "desc", variant.desc);
    addString(rows, "genericVariants", variant.key, "namePrefix", variant.namePrefix);
    addString(rows, "genericVariants", variant.key, "nameSuffix", variant.nameSuffix);
  }
  addNameStrings(rows, "weapons", payload.weapons);
  addNameStrings(rows, "armor", payload.armor);
  addNameStrings(rows, "alignments", payload.alignments);
  addNameStrings(rows, "deities", payload.deities);
  addNameStrings(rows, "beasts", payload.beasts);
  addNameStrings(rows, "conditions", payload.conditions);
  for (const mastery of Object.keys(WEAPON_MASTERY_DESCRIPTIONS) as WeaponMasteryProperty[]) {
    addString(rows, "glossary", "weaponMasteryDesc", mastery, WEAPON_MASTERY_DESCRIPTIONS[mastery]);
  }
  return rows;
}

export function buildFixtureCatalogPayload(): CatalogPayload {
  const species = (speciesJson as Omit<SpeciesData, "features">[]).map((s) => withSpeciesFeatures(s));
  const weapons = (weaponsJson as Omit<WeaponData, "weightLb" | "cost">[]).map(withWeaponStats);
  const armor = (armorJson as Omit<ArmorData, "weightLb" | "cost">[]).map(withArmorStats);

  const partial = {
    classes: classesJson as ClassData[],
    subclasses: subclassesJson as SubclassData[],
    classSpellLists: classSpellListsJson as Record<string, ClassSpellList>,
    spells: spellsJson as SpellData[],
    species,
    backgrounds: backgroundsJson as BackgroundData[],
    deities: deitiesJson as DeityData[],
    beasts: beastsJson as BeastFormData[],
    conditions: conditionsJson as ConditionData[],
    books: booksJson as BookData[],
    feats: featsJson as FeatData[],
    weapons,
    armor,
    alignments: alignmentsJson as AlignmentData[],
    languages: languagesJson as LanguageData[],
    magicItems: magicItemsJson as MagicItemData[],
    genericVariants: genericVariantsJson as GenericVariantData[],
    adventuringGear: adventuringGearJson as AdventuringGearData[],
    ammunitionStats: { ...AMMUNITION_STATS },
    toolStats: { ...TOOL_STATS },
  };

  const uiRows = (uiStringsFixture).catalogStrings;

  return {
    ...partial,
    catalogStrings: [...englishCatalogStrings(partial), ...uiRows],
  };
}
