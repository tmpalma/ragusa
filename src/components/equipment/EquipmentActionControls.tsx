import { useMemo } from "react";
import { MAGIC_ITEMS, findByKey } from "../../data";
import {
  armoryEquipmentActionDisplayName,
  listEquipmentActionDisplays,
  type EquipmentActionDisplay,
} from "../../domain/equipmentActions";
import { resolveEquipmentPick } from "../../domain/equipmentPicks";
import type { StructuredGearDescParts } from "../../domain/adventuringGear";
import { variantRarityLocaleKey } from "../../domain/genericVariantDisplay";
import { collectArmoryChargeTrackers } from "../../domain/genericVariantResolve";
import { findGenericVariant } from "../../domain/genericVariantMatcher";
import {
  armoryRestUsesStorageKey,
  currentEquipmentRestUses,
  equipmentRestUsePoolsForMagicItem,
  equipmentRestUsePoolsForVariant,
  gearRestUsesStorageKey,
  type EquipmentRestUsePool,
} from "../../domain/equipmentRestUses";
import { usesPerRestLabelKey } from "../../domain/combatUseTrackers";
import {
  currentMagicItemCharges,
  magicItemChargeMax,
} from "../../domain/magicItemCharges";
import { useLocale } from "../../i18n/LocaleContext";
import { useMeasurementSystem } from "../../platform/measurementSystem";
import { useCharacter } from "../../state/CharacterContext";
import { CatalogProse } from "../CatalogProse";
import { ResourceCounter } from "../combat/ResourceCounter";
import { GenericVariantDescription } from "./GenericVariantDescription";
import { attunementLabel } from "./attunementLabel";
import combatStyles from "../combat/Combat.module.css";
import styles from "./Equipment.module.css";

function formatMagicItemWeight(
  weightLb: number,
  quantity: number,
  t: (key: string, vars?: Record<string, string | number>) => string,
  formatMass: (pounds: number) => string,
): string {
  const totalWeight = weightLb * quantity;
  const weightLabel = formatMass(totalWeight);
  if (quantity <= 1) {
    return t("equipment.itemWeightOnly", { weight: weightLabel });
  }
  const unitWeight = formatMass(weightLb);
  return t("equipment.itemWeightWithQuantity", { weight: weightLabel, quantity, unitWeight });
}

export function EquipmentActionToggle({
  actionKey,
  visible,
}: {
  actionKey: string;
  visible: boolean;
}) {
  const { character, dispatch } = useCharacter();
  const { t } = useLocale();
  if (!visible) return null;
  const pinned = character.equipmentActionKeys.includes(actionKey);
  return (
    <button
      type="button"
      className={styles.equipmentActionToggle}
      onClick={() =>
        dispatch({
          type: pinned ? "REMOVE_EQUIPMENT_ACTION" : "ADD_EQUIPMENT_ACTION",
          actionKey,
        })
      }
    >
      {pinned ? t("equipment.removeFromActions") : t("equipment.addToActions")}
    </button>
  );
}

function restUsesCounterLabel(pool: EquipmentRestUsePool, t: ReturnType<typeof useLocale>["t"]): string {
  const restLabel = t(usesPerRestLabelKey(pool.recovery));
  if (pool.heading) return `${pool.heading} · ${restLabel}`;
  return restLabel;
}

function EquipmentRestUseTrackers({
  pools,
  storageKeyForPool,
  idPrefix,
  featureName,
}: {
  pools: EquipmentRestUsePool[];
  storageKeyForPool: (pool: EquipmentRestUsePool) => string;
  idPrefix: string;
  featureName: string;
}) {
  const { character, dispatch } = useCharacter();
  const { t } = useLocale();
  if (pools.length === 0) return null;

  return (
    <>
      {pools.map((pool) => {
        const storageKey = storageKeyForPool(pool);
        const label = restUsesCounterLabel(pool, t);
        const current = currentEquipmentRestUses(
          character.equipmentRestUsesRemaining,
          storageKey,
          pool.maxUses,
        );
        return (
          <div
            key={pool.id}
            className={`${combatStyles.embeddedTracker} ${combatStyles.weaponResource}`}
          >
            <ResourceCounter
              id={`${idPrefix}-rest-uses-${pool.id}`}
              label={label}
              current={current}
              max={pool.maxUses}
              decreaseLabel={t("combat.decreaseUses", { feature: label })}
              increaseLabel={t("combat.increaseUses", { feature: label })}
              currentLabel={t("combat.currentUses", { feature: featureName })}
              onChange={(value) =>
                dispatch({ type: "SET_EQUIPMENT_REST_USES", storageKey, value })
              }
            />
          </div>
        );
      })}
    </>
  );
}

function StructuredGearDescSections({
  parts,
  t,
}: {
  parts: StructuredGearDescParts;
  t: (key: string) => string;
}) {
  const { formatProse } = useMeasurementSystem();
  const sections = [
    { key: "ability", label: t("equipment.toolSection.ability"), text: parts.ability },
    { key: "utilize", label: t("equipment.toolSection.utilize"), text: parts.utilize },
    { key: "craft", label: t("equipment.toolSection.craft"), text: parts.craft },
  ].filter((section) => section.text);

  return sections.map((section) => (
    <p key={section.key} className={combatStyles.description}>
      <strong>{section.label}</strong>{" "}
      <CatalogProse variant="inline">{formatProse(section.text!)}</CatalogProse>
    </p>
  ));
}

type DisplayOf<K extends EquipmentActionDisplay["kind"]> = Extract<EquipmentActionDisplay, { kind: K }>;

/** An embedded charges counter labelled with the item name. */
function EquipmentChargesCounter({
  id,
  name,
  current,
  max,
  onChange,
}: {
  id: string;
  name: string;
  current: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const { t } = useLocale();
  return (
    <div className={`${combatStyles.embeddedTracker} ${combatStyles.weaponResource}`}>
      <ResourceCounter
        id={id}
        label={name}
        current={current}
        max={max}
        decreaseLabel={t("equipment.decreaseCharges", { item: name })}
        increaseLabel={t("equipment.increaseCharges", { item: name })}
        currentLabel={t("equipment.currentCharges", { item: name })}
        onChange={onChange}
      />
    </div>
  );
}

function magicGearMetaLine(
  catalogItem: ReturnType<typeof findMagicItem>,
  isAttuned: boolean,
  t: ReturnType<typeof useLocale>["t"],
): string {
  if (!catalogItem) return "";
  const attuneStatus =
    catalogItem.requiresAttunement && (isAttuned ? t("equipment.attuned") : t("equipment.notAttuned"));
  return [
    t(`equipment.rarity.${catalogItem.rarity}`),
    t(`equipment.magicItemCategory.${catalogItem.category}`),
    attunementLabel(catalogItem, t),
    attuneStatus,
  ]
    .filter(Boolean)
    .join(" · ");
}

function findMagicItem(catalogKey: string) {
  return findByKey(MAGIC_ITEMS, catalogKey);
}

function MagicGearActionCard({ display }: { display: DisplayOf<"gear-magic"> }) {
  const { character, dispatch } = useCharacter();
  const { t, tEntity } = useLocale();
  const { formatMass } = useMeasurementSystem();
  const catalogItem = findMagicItem(display.catalogKey);
  const name = tEntity("catalog.magicItems", display.catalogKey, "name", catalogItem?.name ?? display.catalogKey);
  const chargeMax = magicItemChargeMax(display.catalogKey);

  return (
    <article className={combatStyles.card}>
      <h4 className={combatStyles.featureCardTitle}>{name}</h4>
      <p className={combatStyles.meta}>{magicGearMetaLine(catalogItem, display.isAttuned, t)}</p>
      {catalogItem ? (
        <p className={combatStyles.spellMetaLine}>
          {formatMagicItemWeight(catalogItem.weightLb, display.quantity, t, formatMass)}
        </p>
      ) : null}
      {chargeMax != null ? (
        <EquipmentChargesCounter
          id={`equipment-action-charges-${display.catalogKey}`}
          name={name}
          current={currentMagicItemCharges(character.magicItemChargeRemaining, display.catalogKey, chargeMax)}
          max={chargeMax}
          onChange={(value) =>
            dispatch({ type: "SET_MAGIC_ITEM_CHARGE_REMAINING", itemKey: display.catalogKey, value })
          }
        />
      ) : null}
      <GenericVariantDescription
        desc={tEntity("catalog.magicItems", display.catalogKey, "desc", catalogItem?.desc ?? "")}
      />
      <EquipmentRestUseTrackers
        pools={equipmentRestUsePoolsForMagicItem(display.catalogKey)}
        storageKeyForPool={(pool) => gearRestUsesStorageKey(display.catalogKey, pool.id)}
        idPrefix={`equipment-action-${display.catalogKey}`}
        featureName={name}
      />
    </article>
  );
}

function MundaneGearActionCard({ display }: { display: DisplayOf<"gear-mundane"> }) {
  const { t, tEntity } = useLocale();
  const { formatProse } = useMeasurementSystem();
  const resolved = resolveEquipmentPick(display.catalogKey);
  if (resolved?.kind !== "gear" && resolved?.kind !== "homebrew") return null;
  const isHomebrew = resolved.kind === "homebrew";
  const name = isHomebrew
    ? resolved.record.data.name
    : tEntity("catalog.adventuringGear", display.catalogKey, "name", resolved.item.name);
  const category = isHomebrew
    ? t(`equipment.homebrewCategory.${resolved.record.data.category}`)
    : t(`equipment.gearCategory.${resolved.item.category}`);
  const plainDesc = isHomebrew
    ? resolved.record.data.description
    : tEntity("catalog.adventuringGear", display.catalogKey, "desc", display.plainDesc ?? "");

  return (
    <article className={combatStyles.card}>
      <h4 className={combatStyles.featureCardTitle}>{name}</h4>
      <p className={combatStyles.meta}>{category}</p>
      {display.structuredParts ? <StructuredGearDescSections parts={display.structuredParts} t={t} /> : null}
      {!display.structuredParts && display.plainDesc ? (
        <CatalogProse className={combatStyles.description}>{formatProse(plainDesc)}</CatalogProse>
      ) : null}
    </article>
  );
}

function ArmoryActionCard({ display }: { display: DisplayOf<"armory"> }) {
  const { character, dispatch } = useCharacter();
  const { t, tEntity } = useLocale();

  const armoryChargeTracker = useMemo(() => {
    const isPiece = (piece: { id: string }) => piece.id === display.instanceId;
    const weapons = display.pieceKind === "weapon" ? character.weapons.filter(isPiece) : [];
    const armor = display.pieceKind === "armor" ? character.armor.filter(isPiece) : [];
    return collectArmoryChargeTrackers({ weapons, armor })[0] ?? null;
  }, [character.armor, character.weapons, display]);

  const variant = findGenericVariant(display.variantKey);
  const name = armoryEquipmentActionDisplayName(display, tEntity);
  const rarity = display.rarity ? t(variantRarityLocaleKey(display.rarity), undefined, display.rarity) : "";
  const attune = variant?.requiresAttunement ? t("equipment.attunement") : null;

  return (
    <article className={combatStyles.card}>
      <h4 className={combatStyles.featureCardTitle}>{name}</h4>
      <p className={combatStyles.meta}>{[rarity, attune].filter(Boolean).join(" · ")}</p>
      {armoryChargeTracker ? (
        <EquipmentChargesCounter
          id={`equipment-action-armory-charges-${display.instanceId}`}
          name={name}
          current={character.featSpellUses[armoryChargeTracker.storageKey] ?? armoryChargeTracker.maxUses}
          max={armoryChargeTracker.maxUses}
          onChange={(value) => dispatch({ type: "SET_FEAT_SPELL_USES", featKey: armoryChargeTracker.storageKey, value })}
        />
      ) : null}
      <GenericVariantDescription
        desc={tEntity("catalog.genericVariants", display.variantKey, "desc", variant?.desc ?? "")}
      />
      <EquipmentRestUseTrackers
        pools={equipmentRestUsePoolsForVariant(display.variantKey)}
        storageKeyForPool={(pool) => armoryRestUsesStorageKey(display.instanceId, pool.id)}
        idPrefix={`equipment-action-armory-${display.instanceId}`}
        featureName={name}
      />
    </article>
  );
}

function EquipmentActionDisplayCard({ display }: { display: EquipmentActionDisplay }) {
  if (display.kind === "gear-magic") return <MagicGearActionCard display={display} />;
  if (display.kind === "gear-mundane") return <MundaneGearActionCard display={display} />;
  return <ArmoryActionCard display={display} />;
}

export function EquipmentActionDescriptionsList() {
  const { character } = useCharacter();
  const displays = listEquipmentActionDisplays(character);
  if (displays.length === 0) return null;

  return (
    <div className={combatStyles.cards}>
      {displays.map((display) => (
        <EquipmentActionDisplayCard key={display.actionKey} display={display} />
      ))}
    </div>
  );
}
