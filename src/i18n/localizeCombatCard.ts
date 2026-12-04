import type { CombatCard, SpellCombatMeta } from "../domain/combatActions";
import { localizedVariantDisplayName } from "../domain/genericVariantDisplay";
import { findGenericVariant } from "../domain/genericVariantMatcher";
import { formatSpeciesFeatureCombatTitle } from "../domain/speciesFeatures";
import { formatModifier } from "../domain/modifiers";
import type { TranslateFn } from "./LocaleContext";

type GlossaryTranslate = (category: string, sourceText: string) => string;

const KNOWN_DAMAGE_TYPES = [
  "Bludgeoning",
  "Piercing",
  "Slashing",
  "Acid",
  "Cold",
  "Fire",
  "Force",
  "Lightning",
  "Necrotic",
  "Poison",
  "Psychic",
  "Radiant",
  "Thunder",
].sort((a, b) => b.length - a.length);

/** Localize trailing damage type in weapon/beast attack meta (e.g. `1d8+3 Slashing`). */
export function localizeWeaponDamageLine(
  damage: string,
  tGlossary: GlossaryTranslate,
): string {
  for (const type of KNOWN_DAMAGE_TYPES) {
    const suffix = ` ${type}`;
    if (damage.endsWith(suffix)) {
      return `${damage.slice(0, -suffix.length)} ${tGlossary("damageType", type)}`;
    }
  }
  return damage;
}

function attackMetaLine(
  attackMeta: NonNullable<CombatCard["attackMeta"]>,
  t: TranslateFn,
  tGlossary: GlossaryTranslate,
): string {
  const damage = localizeWeaponDamageLine(attackMeta.damage, tGlossary);
  if (attackMeta.ability) {
    return t("combat.attackMetaWithAbility", {
      bonus: attackMeta.bonus,
      damage,
      ability: t(`rules.ability.${attackMeta.ability}`),
    });
  }
  return t("combat.attackMeta", { bonus: attackMeta.bonus, damage });
}

type EntityTranslate = (catalogPrefix: string, entityKey: string, field: string, fallback?: string) => string;

interface LocalizedCombatCard {
  name: string;
  description: string;
  meta?: string;
  offHandMeta?: string;
  spellLevelSchool?: string;
  spellLines?: string[];
  spellAttackLine?: string;
  spellDamageLine?: string;
}

interface CombatCardLocalizeContext {
  t: TranslateFn;
  tEntity: EntityTranslate;
  tGlossary: GlossaryTranslate;
  formatProse: (text: string) => string;
  meta?: string;
  offHandMeta?: string;
}

function plainCard(card: CombatCard, ctx: CombatCardLocalizeContext, name = card.name): LocalizedCombatCard {
  return { name, description: ctx.formatProse(card.description), meta: ctx.meta, offHandMeta: ctx.offHandMeta };
}

function localizeStandardCard(card: CombatCard, ctx: CombatCardLocalizeContext): LocalizedCombatCard {
  const { t } = ctx;
  return {
    name: t(`${card.messageKey}.name`, undefined, card.name),
    description: ctx.formatProse(t(`${card.messageKey}.description`, undefined, card.description)),
    meta: ctx.meta,
    offHandMeta: ctx.offHandMeta,
  };
}

function weaponDescription(description: string, ctx: CombatCardLocalizeContext): string {
  const { t, tGlossary } = ctx;
  const masteryMatch = / · Mastery: (.+)$|^Mastery: (.+)$/.exec(description);
  const masteryName = masteryMatch?.[1] ?? masteryMatch?.[2];
  const baseDescription = description.replace(/ · Mastery: .+$|^Mastery: .+$/, "");
  const descriptionParts = baseDescription
    ? baseDescription.split(", ").map((prop: string) => tGlossary("weaponProperty", prop))
    : [];
  if (masteryName) {
    descriptionParts.push(t("combat.weaponMasteryLine", { mastery: tGlossary("weaponProperty", masteryName) }));
  }
  return descriptionParts.length > 0
    ? descriptionParts.join(", ")
    : t("combat.noSpecialProperties", undefined, "No special properties.");
}

function localizeWeaponCard(card: CombatCard, ctx: CombatCardLocalizeContext): LocalizedCombatCard {
  const { tEntity } = ctx;
  const name = card.magicItemKey
    ? tEntity("catalog.magicItems", card.magicItemKey, "name", card.name)
    : localizedVariantDisplayName(
        tEntity("catalog.weapons", card.entityKey ?? "", "name", card.name),
        findGenericVariant(card.variantKey),
        tEntity,
      );
  return {
    name,
    description: ctx.formatProse(weaponDescription(card.description, ctx)),
    meta: ctx.meta,
    offHandMeta: ctx.offHandMeta,
  };
}

function localizeFeatCard(card: CombatCard, ctx: CombatCardLocalizeContext): LocalizedCombatCard {
  const { t, tEntity } = ctx;
  if (card.referenceOptions?.length) {
    return {
      name: tEntity("catalog.feats", card.entityKey ?? "", "name", card.name),
      description: "",
      meta: ctx.meta,
      offHandMeta: ctx.offHandMeta,
    };
  }
  if (!card.entityKey) return plainCard(card, ctx);
  const featName = tEntity("catalog.feats", card.entityKey, "name", card.entityKey);
  if (card.name === featName) return plainCard(card, ctx);
  const title = t(
    "combat.featAbilityCardTitle",
    { featName, abilityName: card.name },
    `${featName} - ${card.name}`,
  );
  return plainCard(card, ctx, title);
}

function localizeSpeciesTraitCard(card: CombatCard, ctx: CombatCardLocalizeContext): LocalizedCombatCard {
  if (!card.entityKey || !card.traitSlug) return plainCard(card, ctx);
  const { t, tEntity } = ctx;
  return {
    name: formatSpeciesFeatureCombatTitle(card.entityKey, card.traitSlug, card.name, t, tEntity),
    description: ctx.formatProse(
      t(`catalog.species.${card.entityKey}.trait.${card.traitSlug}.desc`, undefined, card.description),
    ),
    meta: ctx.meta,
    offHandMeta: ctx.offHandMeta,
  };
}

function classFeatureCardTitle(card: CombatCard, classKey: string, featureName: string, ctx: CombatCardLocalizeContext) {
  const { t, tEntity } = ctx;
  if (card.combatParentName) {
    return t(
      "combat.nestedClassFeatureTitle",
      { classFeatureName: card.combatParentName, abilityName: featureName },
      `${card.combatParentName} - ${featureName}`,
    );
  }
  const className = tEntity("catalog.classes", classKey, "name", classKey);
  const classFeatureLabel = t("combat.classFeatureLabel", undefined, "Class Feature");
  return t(
    "combat.classFeatureCardTitle",
    { className, classFeatureLabel, featureName },
    `${className} ${classFeatureLabel} - ${featureName}`,
  );
}

function localizeClassFeatureCard(card: CombatCard, ctx: CombatCardLocalizeContext): LocalizedCombatCard {
  if (!card.entityKey || !card.traitSlug) return plainCard(card, ctx);
  const featureCatalogKey = `${card.entityKey}.feature.${card.traitSlug}`;
  const featureName = ctx.tEntity("catalog.classes", featureCatalogKey, "name", card.name);
  return {
    name: classFeatureCardTitle(card, card.entityKey, featureName, ctx),
    description: ctx.formatProse(ctx.tEntity("catalog.classes", featureCatalogKey, "desc", card.description)),
    meta: ctx.meta,
    offHandMeta: ctx.offHandMeta,
  };
}

function spellAttackLine(spellMeta: SpellCombatMeta, t: TranslateFn): string | undefined {
  if (spellMeta.spellAttackBonus == null) return undefined;
  const bonus = formatModifier(spellMeta.spellAttackBonus);
  return spellMeta.spellDamage
    ? t("combat.spellAttackWithDamage", { bonus, damage: spellMeta.spellDamage })
    : t("combat.spellAttack", { bonus });
}

function localizeSpellCard(card: CombatCard, ctx: CombatCardLocalizeContext): LocalizedCombatCard {
  const { t, tEntity, tGlossary, formatProse } = ctx;
  const name = tEntity("catalog.spells", card.entityKey ?? "", "name", card.name);
  const spellMeta = card.spellMeta;
  if (!spellMeta) return { name, description: "" };

  const levelLabel =
    spellMeta.level === 0 ? t("spells.cantrip") : t("spells.spellLevel", { level: spellMeta.level });
  const concentrationMark = spellMeta.concentration ? t("spells.concentrationMark") : "";
  const spellLines = [
    t("combat.spellRange", { range: spellMeta.range }),
    t("combat.spellComponents", { components: spellMeta.components }),
    t("combat.spellDuration", { duration: spellMeta.duration, concentrationMark }),
  ].map((line) => formatProse(line));
  const saveLine = spellMeta.saveAbility
    ? t("combat.spellSave", { ability: t(`rules.ability.${spellMeta.saveAbility}`), dc: spellMeta.saveDc ?? "" })
    : undefined;

  return {
    name,
    description: "",
    spellLevelSchool: `${levelLabel}, ${tGlossary("spellSchool", spellMeta.school)}`,
    spellLines,
    spellAttackLine: spellAttackLine(spellMeta, t),
    spellDamageLine:
      spellMeta.spellAttackBonus == null && spellMeta.spellDamage ? spellMeta.spellDamage : undefined,
    meta: saveLine,
  };
}

function localizeBeastAttackCard(card: CombatCard, ctx: CombatCardLocalizeContext): LocalizedCombatCard {
  const beastName = ctx.tEntity("catalog.beasts", card.entityKey ?? "", "name", "");
  return plainCard(card, ctx, beastName ? `${beastName}: ${card.name}` : card.name);
}

const CARD_LOCALIZERS: Partial<
  Record<CombatCard["kind"], (card: CombatCard, ctx: CombatCardLocalizeContext) => LocalizedCombatCard>
> = {
  "standard-action": localizeStandardCard,
  "unarmed-strike": localizeStandardCard,
  "opportunity-attack": localizeStandardCard,
  "light-extra-attack": localizeStandardCard,
  weapon: localizeWeaponCard,
  feat: localizeFeatCard,
  "species-trait": localizeSpeciesTraitCard,
  "class-feature": localizeClassFeatureCard,
  spell: localizeSpellCard,
  "beast-attack": localizeBeastAttackCard,
};

export function localizeCombatCard(
  card: CombatCard,
  t: TranslateFn,
  tEntity: EntityTranslate,
  tGlossary: GlossaryTranslate,
  formatProse: (text: string) => string = (text) => text,
): LocalizedCombatCard {
  const offHandDamage = card.attackMeta?.offHandDamage;
  const ctx: CombatCardLocalizeContext = {
    t,
    tEntity,
    tGlossary,
    formatProse,
    meta: card.displayMeta ?? (card.attackMeta ? attackMetaLine(card.attackMeta, t, tGlossary) : undefined),
    offHandMeta: offHandDamage
      ? t("combat.offHandDamageMeta", { damage: localizeWeaponDamageLine(offHandDamage, tGlossary) })
      : undefined,
  };
  const localize = CARD_LOCALIZERS[card.kind] ?? plainCard;
  return localize(card, ctx);
}
