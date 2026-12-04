import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import alignmentsJson from "../catalog-source/generated/alignments.json" with { type: "json" };
import languagesJson from "../catalog-source/generated/languages.json" with { type: "json" };
import armorJson from "../catalog-source/generated/armor.json" with { type: "json" };
import backgroundsJson from "../catalog-source/generated/backgrounds.json" with { type: "json" };
import classesJson from "../catalog-source/generated/classes.json" with { type: "json" };
import { SUBCLASSES } from "./adapters/subclassCatalog.js";
import { CONDITIONS } from "./adapters/conditions.js";
import { WILD_SHAPE_BEASTS } from "./adapters/wildShapeBeasts.js";
import featsJson from "../catalog-source/generated/feats.json" with { type: "json" };
import speciesJson from "../catalog-source/generated/species.json" with { type: "json" };
import weaponsJson from "../catalog-source/generated/weapons.json" with { type: "json" };
import type {
  AlignmentData,
  DeityData,
  LanguageData,
  ArmorData,
  BackgroundData,
  ClassData,
  FeatData,
  SpeciesData,
  SpellData,
  WeaponData,
  WeaponMasteryProperty,
  MagicItemData,
  AdventuringGearData,
  GenericVariantData,
} from "../src/data/types.js";
import deitiesJson from "./adapters/deities.json" with { type: "json" };
import genericVariantsJson from "./adapters/genericVariants.json" with { type: "json" };
import { WEAPON_MASTERY_DESCRIPTIONS } from "./adapters/weaponMasteryDescriptions.js";

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function appendSection(lines: string[], key: string, value: string) {
  lines.push(`## ${key}`);
  lines.push(value);
  lines.push("");
}

interface CatalogMarkdownOptions {
  species?: SpeciesData[];
  backgrounds?: BackgroundData[];
  feats?: FeatData[];
  magicItems?: MagicItemData[];
  adventuringGear?: AdventuringGearData[];
  genericVariants?: GenericVariantData[];
  classes?: ClassData[];
}

/** Builds one catalog file from the sections `fill` appends. */
function catalogFile(fill: (lines: string[]) => void): string {
  const lines: string[] = [];
  fill(lines);
  return lines.join("\n").trimEnd() + "\n";
}

function nameDescFile(entries: readonly { key: string; name: string; desc: string }[]): string {
  return catalogFile((lines) => {
    for (const entry of entries) {
      appendSection(lines, `${entry.key}.name`, entry.name);
      appendSection(lines, `${entry.key}.desc`, entry.desc);
    }
  });
}

function appendStartingEquipment(
  lines: string[],
  ownerKey: string,
  startingEquipment: readonly { label: string; items: readonly string[] }[],
) {
  for (const option of startingEquipment) {
    for (const item of option.items) {
      appendSection(lines, `${ownerKey}.equipment.${slugify(option.label)}.${slugify(item)}`, item);
    }
  }
}

function speciesFile(speciesList: SpeciesData[]): string {
  return catalogFile((lines) => {
    for (const species of speciesList) {
      appendSection(lines, `${species.key}.name`, species.name);
      for (const trait of species.traits) {
        const traitSlug = slugify(trait.name);
        appendSection(lines, `${species.key}.trait.${traitSlug}.name`, trait.name);
        appendSection(lines, `${species.key}.trait.${traitSlug}.desc`, trait.desc);
      }
    }
  });
}

function classesFile(classes: ClassData[]): string {
  return catalogFile((lines) => {
    for (const cls of classes) {
      appendSection(lines, `${cls.key}.name`, cls.name);
      for (const feature of cls.features ?? []) {
        appendSection(lines, `${cls.key}.feature.${feature.key}.name`, feature.name);
        appendSection(lines, `${cls.key}.feature.${feature.key}.desc`, feature.desc);
      }
      appendStartingEquipment(lines, cls.key, cls.startingEquipment);
    }
    for (const subclass of SUBCLASSES) {
      const subclassKey = `${subclass.classKey}.subclass.${subclass.key}`;
      appendSection(lines, `${subclassKey}.name`, subclass.name);
      appendSection(lines, `${subclassKey}.desc`, subclass.desc);
      for (const feature of subclass.features) {
        appendSection(lines, `${subclassKey}.feature.${feature.key}.name`, feature.name);
        appendSection(lines, `${subclassKey}.feature.${feature.key}.desc`, feature.desc);
      }
    }
  });
}

function backgroundsFile(backgrounds: BackgroundData[]): string {
  return catalogFile((lines) => {
    for (const bg of backgrounds) {
      appendSection(lines, `${bg.key}.name`, bg.name);
      appendStartingEquipment(lines, bg.key, bg.startingEquipment);
    }
  });
}

function beastsFile(): string {
  return catalogFile((lines) => {
    for (const beast of WILD_SHAPE_BEASTS) {
      appendSection(lines, `${beast.key}.name`, beast.name);
      for (const trait of beast.traits ?? []) {
        appendSection(lines, `${beast.key}.trait.${slugify(trait.name)}.name`, trait.name);
        appendSection(lines, `${beast.key}.trait.${slugify(trait.name)}.desc`, trait.desc);
      }
    }
  });
}

function weaponsFile(): string {
  return catalogFile((lines) => {
    for (const weapon of weaponsJson as WeaponData[]) {
      appendSection(lines, `${weapon.key}.name`, weapon.name);
      appendSection(lines, `${weapon.key}.damageType`, weapon.damageType);
      for (const prop of weapon.properties) {
        appendSection(lines, `${weapon.key}.property.${slugify(prop)}`, prop);
      }
    }
  });
}

function namesFile(entries: readonly { key: string; name: string }[]): string {
  return catalogFile((lines) => {
    for (const entry of entries) appendSection(lines, `${entry.key}.name`, entry.name);
  });
}

function alignmentsFile(): string {
  return catalogFile((lines) => {
    for (const alignment of alignmentsJson as AlignmentData[]) {
      appendSection(lines, `${alignment.key}.name`, alignment.name);
      appendSection(lines, `${alignment.key}.description`, alignment.description);
    }
  });
}

const DEITY_TEXT_FIELDS = ["title", "symbol", "portfolio", "worshipers", "plane", "category"] as const;

function deitiesFile(): string {
  return catalogFile((lines) => {
    const pantheons = new Set<string>();
    for (const deity of deitiesJson as DeityData[]) {
      pantheons.add(deity.pantheon);
      appendSection(lines, `${deity.key}.name`, deity.name);
      for (const field of DEITY_TEXT_FIELDS) {
        const value = deity[field];
        if (value) appendSection(lines, `${deity.key}.${field}`, value);
      }
      if (deity.altNames?.length) appendSection(lines, `${deity.key}.altNames`, deity.altNames.join(", "));
    }
    for (const pantheon of [...pantheons].sort()) {
      appendSection(lines, `pantheon.${slugify(pantheon)}`, pantheon);
    }
  });
}

function weaponGlossaryTerms(): { damageTypes: Set<string>; weaponProperties: Set<string> } {
  const damageTypes = new Set<string>();
  const weaponProperties = new Set<string>();
  for (const weapon of weaponsJson as WeaponData[]) {
    if (weapon.damageType) damageTypes.add(weapon.damageType);
    for (const prop of weapon.properties) weaponProperties.add(prop);
    if (weapon.mastery) weaponProperties.add(weapon.mastery);
  }
  for (const mastery of Object.keys(WEAPON_MASTERY_DESCRIPTIONS) as WeaponMasteryProperty[]) {
    weaponProperties.add(mastery);
  }
  return { damageTypes, weaponProperties };
}

function startingEquipmentItems(): Set<string> {
  const items = new Set<string>();
  const owners = [...(classesJson as ClassData[]), ...(backgroundsJson as BackgroundData[])];
  for (const owner of owners) {
    for (const option of owner.startingEquipment) {
      for (const item of option.items) items.add(item);
    }
  }
  return items;
}

function speedTypes(): Set<string> {
  const types = new Set<string>();
  for (const creature of [...(speciesJson as SpeciesData[]), ...WILD_SHAPE_BEASTS]) {
    for (const speed of creature.speeds) types.add(speed.type);
  }
  return types;
}

function glossaryFile(): string {
  const { damageTypes, weaponProperties } = weaponGlossaryTerms();
  return catalogFile((lines) => {
    for (const type of [...damageTypes].sort()) appendSection(lines, `damageType.${type}`, type);
    for (const prop of [...weaponProperties].sort()) appendSection(lines, `weaponProperty.${prop}`, prop);
    for (const item of [...startingEquipmentItems()].sort()) appendSection(lines, `equipmentItem.${item}`, item);
    for (const type of [...speedTypes()].sort()) {
      appendSection(lines, `speedType.${type}`, type.charAt(0).toUpperCase() + type.slice(1));
    }
    for (const mastery of (Object.keys(WEAPON_MASTERY_DESCRIPTIONS) as WeaponMasteryProperty[]).sort()) {
      appendSection(lines, `weaponMasteryDesc.${mastery}`, WEAPON_MASTERY_DESCRIPTIONS[mastery]);
    }
  });
}

export function buildCatalogMarkdown(
  spells: SpellData[] = [],
  options: CatalogMarkdownOptions = {},
): Record<string, string> {
  return {
    "species.md": speciesFile(options.species ?? (speciesJson as SpeciesData[])),
    "classes.md": classesFile(options.classes ?? (classesJson as ClassData[])),
    "backgrounds.md": backgroundsFile(options.backgrounds ?? (backgroundsJson as BackgroundData[])),
    "feats.md": nameDescFile(options.feats ?? (featsJson as FeatData[])),
    "conditions.md": nameDescFile(CONDITIONS),
    "beasts.md": beastsFile(),
    "spells.md": nameDescFile(spells),
    "magicItems.md": nameDescFile(options.magicItems ?? []),
    "adventuringGear.md": nameDescFile(options.adventuringGear ?? []),
    "genericVariants.md": nameDescFile(options.genericVariants ?? (genericVariantsJson as GenericVariantData[])),
    "weapons.md": weaponsFile(),
    "armor.md": namesFile(armorJson as ArmorData[]),
    "alignments.md": alignmentsFile(),
    "deities.md": deitiesFile(),
    "languages.md": namesFile(languagesJson as LanguageData[]),
    "glossary.md": glossaryFile(),
  };
}

export async function writeLocaleCatalog(
  locale: string = "en",
  spells: SpellData[] = [],
  options: CatalogMarkdownOptions = {},
) {
  const outDir = path.join(import.meta.dirname, "..", "catalog-source", "locales", locale, "catalog");
  await mkdir(outDir, { recursive: true });
  const files = buildCatalogMarkdown(spells, options);
  for (const [filename, content] of Object.entries(files)) {
    await writeFile(path.join(outDir, filename), content);
    console.log(`[write] catalog-source/locales/${locale}/catalog/${filename}`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeLocaleCatalog().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
