import { useState, type ReactNode } from "react";
import { CatalogProse } from "../CatalogProse";
import { ARMOR, MAGIC_ITEMS, WEAPONS, findByKey } from "../../data";
import type { CurrencyDenomination } from "../../data/types";
import {
  ATTUNED_SLOT_MAX,
  countAttunedSlots,
  listAttunedDisplayItems,
  maxWondrousAttunementPicks,
  type AttunedArmoryDisplayItem,
  type AttunedDisplayItem,
  type AttunedWondrousDisplayItem,
} from "../../domain/attunement";
import { localizedVariantDisplayName } from "../../domain/genericVariantDisplay";
import { findGenericVariant } from "../../domain/genericVariantMatcher";
import { attunementEligibleCarriedKeys, attunementEligibleMagicItems } from "../../domain/magicItems";
import {
  hasStructuredGearDesc,
  parseStructuredGearDesc,
  selectedAdventuringGearKeys,
  type AdventuringGearEntry,
  type StructuredGearDescParts,
} from "../../domain/adventuringGear";
import { formatHomebrewRangeLine } from "../../domain/homebrewItemInput";
import { isHomebrewGearKey } from "../../domain/homebrewItems";
import {
  availableEquipmentPickFilters,
  equipmentPickValueCp,
  filterEquipmentPickCatalog,
  filterEquipmentPickComboboxOptionsByQuery,
  isHomebrewEquipmentPickFilter,
  isMagicEquipmentPickFilter,
  MAGIC_ITEM_RARITY_ORDER,
  mergedEquipmentPickCatalog,
  resolveEquipmentPick,
  sortEquipmentPickComboboxOptionsByLabel,
  sortEquipmentPickEntries,
  type EquipmentPickFilter,
} from "../../domain/equipmentPicks";
import { formatCoinBreakdown, formatItemCost } from "../../domain/equipmentFormat";
import {
  adventuringGearEntryValueCp,
  adventuringGearEntryWeightLb,
  isGearPack,
  packContentMax,
  packExpendableContents,
  resolvedPackRemaining,
} from "../../domain/gearPacks";
import { useLocale } from "../../i18n/LocaleContext";
import { useMeasurementSystem } from "../../platform/measurementSystem";
import { useCharacter } from "../../state/CharacterContext";
import { EquipmentActionToggle } from "./EquipmentActionControls";
import { gearEquipmentActionKey } from "../../domain/equipmentActions";
import { GenericVariantDescription } from "./GenericVariantDescription";
import { CollapsiblePane } from "../CollapsiblePane";
import { ResourceCounter } from "../combat/ResourceCounter";
import { ConfirmRemoveButton } from "../confirm/ConfirmRemoveButton";
import { CappedPickList } from "../form/CappedPickList";
import { Combobox } from "../form/Combobox";
import { attunementLabel } from "./attunementLabel";
import { ContainerContentsPanel } from "./ContainerContentsPanel";
import { StoreInControl } from "./StoreInControl";
import { isContainerCatalogKey } from "../../domain/itemContainers";
import combatStyles from "../combat/Combat.module.css";
import styles from "./Equipment.module.css";


function localizedCatalogEntryName(
  entry: { key: string; name: string; kind: string },
  tEntity: (catalogPrefix: string, entityKey: string, field: string, fallback?: string) => string,
): string {
  const catalogPrefix = entry.kind === "gear" ? "catalog.adventuringGear" : "catalog.magicItems";
  return tEntity(catalogPrefix, entry.key, "name", entry.name);
}
function currencyAbbreviations(t: (key: string) => string): Record<CurrencyDenomination, string> {
  return {
    pp: t("equipment.currencyAbbr.pp"),
    gp: t("equipment.currencyAbbr.gp"),
    ep: t("equipment.currencyAbbr.ep"),
    sp: t("equipment.currencyAbbr.sp"),
    cp: t("equipment.currencyAbbr.cp"),
  };
}

function equipmentFilterLabel(
  filterKey: EquipmentPickFilter,
  t: (key: string) => string,
  tEntity: ReturnType<typeof useLocale>["tEntity"],
): string {
  if (isHomebrewEquipmentPickFilter(filterKey)) {
    return tEntity("catalog.equipment", "", "customItems", "Custom Items");
  }
  if (isMagicEquipmentPickFilter(filterKey)) {
    return t(`equipment.pickFilter.${filterKey}`);
  }
  return t(`equipment.gearCategory.${filterKey}`);
}

function formatGearPhysicalStats(
  weightLb: number,
  quantity: number,
  cost: { amount: number; denomination: CurrencyDenomination },
  abbreviations: Record<CurrencyDenomination, string>,
  t: (key: string, vars?: Record<string, string | number>) => string,
  formatMass: (pounds: number) => string,
): string {
  const totalWeight = weightLb * quantity;
  const totalCostAmount = cost.amount * quantity;
  const totalCost = formatItemCost({ ...cost, amount: totalCostAmount }, abbreviations);
  const weightLabel = formatMass(totalWeight);
  if (quantity <= 1) {
    return t("equipment.itemStats", { weight: weightLabel, cost: totalCost });
  }
  const unitWeight = formatMass(weightLb);
  const unitCost = formatItemCost(cost, abbreviations);
  return t("equipment.itemStatsWithQuantity", {
    weight: weightLabel,
    cost: totalCost,
    quantity,
    unitWeight,
    unitCost,
  });
}

function formatGearEntryPhysicalStats(
  entry: AdventuringGearEntry,
  weightLb: number,
  abbreviations: Record<CurrencyDenomination, string>,
  t: (key: string, vars?: Record<string, string | number>) => string,
  formatMass: (pounds: number) => string,
): string {
  const effectiveWeight = adventuringGearEntryWeightLb(entry, weightLb);
  const effectiveValueCp = adventuringGearEntryValueCp(entry, equipmentPickValueCp(entry.key, 1));
  const totalCost = formatCoinBreakdown(effectiveValueCp, abbreviations);
  const weightLabel = formatMass(effectiveWeight);
  if (entry.quantity <= 1) {
    return t("equipment.itemStats", { weight: weightLabel, cost: totalCost });
  }
  const unitWeight = formatMass(effectiveWeight / entry.quantity);
  const unitCost = formatCoinBreakdown(effectiveValueCp / entry.quantity, abbreviations);
  return t("equipment.itemStatsWithQuantity", {
    weight: weightLabel,
    cost: totalCost,
    quantity: entry.quantity,
    unitWeight,
    unitCost,
  });
}

function PackSuppliesCounters({ entry }: { entry: AdventuringGearEntry }) {
  const { dispatch } = useCharacter();
  const { t, tEntity } = useLocale();
  const expendables = packExpendableContents(entry.key);
  if (expendables.length === 0) return null;

  const remaining = resolvedPackRemaining(entry);
  return (
    <div className={styles.packSuppliesCounters}>
      {expendables.map((content) => {
        const itemName = tEntity("catalog.adventuringGear", content.itemKey, "name", content.itemKey);
        const max = packContentMax(entry.key, content.itemKey, entry.quantity);
        const current = remaining[content.itemKey] ?? max;
        return (
          <ResourceCounter
            key={content.itemKey}
            id={`pack-${entry.key}-${content.itemKey}-remaining`}
            label={itemName}
            current={current}
            max={max}
            decreaseLabel={t("equipment.decreasePackSupply", { item: itemName })}
            increaseLabel={t("equipment.increasePackSupply", { item: itemName })}
            currentLabel={t("equipment.currentPackSupply", { item: itemName })}
            onChange={(value) =>
              dispatch({
                type: "SET_PACK_CONTENT_REMAINING",
                packKey: entry.key,
                itemKey: content.itemKey,
                value,
              })
            }
          />
        );
      })}
    </div>
  );
}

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

function pickDisplayName(
  key: string,
  tEntity: ReturnType<typeof useLocale>["tEntity"],
): string {
  const resolved = resolveEquipmentPick(key);
  if (!resolved) return key;
  if (resolved.kind === "homebrew") return resolved.record.data.name;
  if (resolved.kind === "gear") {
    return tEntity("catalog.adventuringGear", key, "name", resolved.item.name);
  }
  return tEntity("catalog.magicItems", key, "name", resolved.item.name);
}

function armoryAttunedDisplayName(
  item: AttunedArmoryDisplayItem,
  tEntity: ReturnType<typeof useLocale>["tEntity"],
): string {
  const catalogKey = item.pieceKind === "weapon" ? "catalog.weapons" : "catalog.armor";
  const base =
    item.pieceKind === "weapon"
      ? findByKey(WEAPONS, item.baseKey)
      : findByKey(ARMOR, item.baseKey);
  const baseName = tEntity(catalogKey, item.baseKey, "name", base?.name ?? item.baseKey);
  return localizedVariantDisplayName(baseName, findGenericVariant(item.variantKey), tEntity);
}

function attunedDisplayItemKey(item: AttunedDisplayItem): string {
  return item.source === "wondrous" ? item.key : `armory:${item.instanceId}`;
}

function AttunedWondrousDescriptionCard({
  item,
}: {
  item: AttunedWondrousDisplayItem;
}) {
  const { t, tEntity } = useLocale();
  const { formatMass } = useMeasurementSystem();
  const key = item.key;
  const catalogItem = findByKey(MAGIC_ITEMS, key);
  const name = tEntity("catalog.magicItems", key, "name", catalogItem?.name ?? key);
  const rarity = catalogItem ? t(`equipment.rarity.${catalogItem.rarity}`) : "";
  const category = catalogItem ? t(`equipment.magicItemCategory.${catalogItem.category}`) : "";
  const attune = catalogItem?.attuneNote
    ? `${t("equipment.attunement")} (${catalogItem.attuneNote})`
    : t("equipment.attunement");

  return (
    <article className={combatStyles.card}>
      <h4>{name}</h4>
      <p className={combatStyles.meta}>{[rarity, category, attune].filter(Boolean).join(" · ")}</p>
      {catalogItem ? (
        <p className={combatStyles.spellMetaLine}>{formatMagicItemWeight(catalogItem.weightLb, 1, t, formatMass)}</p>
      ) : null}
      <GenericVariantDescription
        desc={tEntity("catalog.magicItems", key, "desc", catalogItem?.desc ?? "")}
      />
      <EquipmentActionToggle actionKey={gearEquipmentActionKey(key)} visible />
    </article>
  );
}

export function MagicItemsSection() {
  const { character, dispatch } = useCharacter();
  const { t, tEntity } = useLocale();
  const displayItems = listAttunedDisplayItems(character);
  const wondrousDisplayItems = displayItems.filter(
    (item): item is AttunedWondrousDisplayItem => item.source === "wondrous",
  );
  const armoryDisplayItems = displayItems.filter((item): item is AttunedArmoryDisplayItem => item.source === "armory");
  const picked = new Set(character.attunedMagicItemKeys);
  const carriedAttuneKeys = new Set(attunementEligibleCarriedKeys(character.adventuringGear));
  const eligible = attunementEligibleMagicItems().filter((item) => carriedAttuneKeys.has(item.key));
  const options = eligible
    .filter((item) => !picked.has(item.key))
    .sort((a, b) => {
      const rarityDelta =
        MAGIC_ITEM_RARITY_ORDER.indexOf(a.rarity) - MAGIC_ITEM_RARITY_ORDER.indexOf(b.rarity);
      if (rarityDelta !== 0) return rarityDelta;
      return a.name.localeCompare(b.name);
    })
    .map((item) => ({
      key: item.key,
      label: tEntity("catalog.magicItems", item.key, "name", item.name),
      group: t(`equipment.rarity.${item.rarity}`),
    }));

  return (
    <section className={styles.equipmentSection}>
      <h3>{t("equipment.magicItems")}</h3>
      <CappedPickList
        id="attuned-magic-item-select"
        groupLabel={t("equipment.attunedMagicItems", {
          count: countAttunedSlots(character),
          max: ATTUNED_SLOT_MAX,
        })}
        comboboxLabel={t("equipment.magicItem")}
        options={options}
        selectedKeys={character.attunedMagicItemKeys}
        maxCount={maxWondrousAttunementPicks(character)}
        onAdd={(itemKey) => dispatch({ type: "ADD_ATTUNED_MAGIC_ITEM", itemKey })}
        onRemove={(itemKey) => dispatch({ type: "REMOVE_ATTUNED_MAGIC_ITEM", itemKey })}
        renderSelected={(key) => tEntity("catalog.magicItems", key, "name", findByKey(MAGIC_ITEMS, key)?.name ?? key)}
        additionalListItems={armoryDisplayItems.map((item) => ({
          key: attunedDisplayItemKey(item),
          label: (
            <>
              {armoryAttunedDisplayName(item, tEntity)}
              <span className={styles.hint}> ({t("equipment.armory")})</span>
            </>
          ),
        }))}
      />
      {wondrousDisplayItems.length > 0 ? (
        <CollapsiblePane title={t("equipment.magicItemDescriptions")}>
          <div className={combatStyles.cards}>
            {wondrousDisplayItems.map((item) => (
              <AttunedWondrousDescriptionCard key={attunedDisplayItemKey(item)} item={item} />
            ))}
          </div>
        </CollapsiblePane>
      ) : null}
      {wondrousDisplayItems.length === 0 && displayItems.length === 0 ? (
        <p className={styles.hint}>{t("equipment.noMagicItems")}</p>
      ) : null}
    </section>
  );
}

function AdventuringGearCardActions({
  itemKey,
  itemName,
  actionVisible,
}: {
  itemKey: string;
  itemName: string;
  actionVisible: boolean;
}) {
  const { dispatch } = useCharacter();
  const { t } = useLocale();
  return (
    <div className={styles.gearCardActions}>
      <EquipmentActionToggle actionKey={gearEquipmentActionKey(itemKey)} visible={actionVisible} />
      <ConfirmRemoveButton
        className={`${styles.button} ${styles.gearCardRemove}`}
        itemName={itemName}
        onConfirm={() => dispatch({ type: "REMOVE_ADVENTURING_GEAR", itemKey })}
      >
        {t("character.remove")}
      </ConfirmRemoveButton>
    </div>
  );
}

function AdventuringGearCollapsibleCard({
  title,
  itemKey,
  itemName,
  actionVisible,
  children,
}: {
  title: string;
  itemKey: string;
  itemName: string;
  actionVisible: boolean;
  children: ReactNode;
}) {
  return (
    <CollapsiblePane variant="nested" defaultOpen={false} title={title}>
      {children}
      <AdventuringGearCardActions itemKey={itemKey} itemName={itemName} actionVisible={actionVisible} />
    </CollapsiblePane>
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

type ResolvedGear = NonNullable<ReturnType<typeof resolveEquipmentPick>>;
type ResolvedGearOf<K extends ResolvedGear["kind"]> = Extract<ResolvedGear, { kind: K }>;

interface GearCardProps {
  entry: AdventuringGearEntry;
  title: string;
  name: string;
}

function GearQuantityCounter({ itemKey, quantity }: { itemKey: string; quantity: number }) {
  const { dispatch } = useCharacter();
  const { t } = useLocale();
  return (
    <div className={combatStyles.weaponResource}>
      <ResourceCounter
        id={`adventuring-gear-${itemKey}-quantity`}
        label={t("equipment.gearQuantity")}
        current={quantity}
        decreaseLabel={t("equipment.decreaseQuantity")}
        increaseLabel={t("equipment.increaseQuantity")}
        currentLabel={t("equipment.currentQuantity")}
        onChange={(value) => dispatch({ type: "SET_ADVENTURING_GEAR_QUANTITY", itemKey, value })}
      />
    </div>
  );
}

function HomebrewGearCard({ entry, title, name, resolved }: GearCardProps & { resolved: ResolvedGearOf<"homebrew"> }) {
  const { t } = useLocale();
  const { formatMass, formatProse, formatLength } = useMeasurementSystem();
  const { key: itemKey, quantity } = entry;
  const { record, item } = resolved;
  const weightKg = record.data.weightKg;
  const weightLabel =
    quantity <= 1
      ? formatMass(item.weightLb, weightKg)
      : t("equipment.itemWeightWithQuantity", {
          weight: formatMass(item.weightLb * quantity, weightKg),
          quantity,
          unitWeight: formatMass(item.weightLb, weightKg),
        });
  const costLabel = formatItemCost({ ...item.cost, amount: item.cost.amount * quantity }, currencyAbbreviations(t));
  const rangeLine = record.data.range
    ? t("equipment.homebrewRange", {
        range: formatHomebrewRangeLine(record.data.range, (feet, meters) => formatLength(feet, meters)),
      })
    : null;
  return (
    <AdventuringGearCollapsibleCard title={title} itemKey={itemKey} itemName={name} actionVisible>
      <p className={combatStyles.meta}>{t(`equipment.homebrewCategory.${record.data.category}`)}</p>
      <p className={combatStyles.spellMetaLine}>{t("equipment.itemStats", { weight: weightLabel, cost: costLabel })}</p>
      {rangeLine ? <p className={combatStyles.spellMetaLine}>{rangeLine}</p> : null}
      <GearQuantityCounter itemKey={itemKey} quantity={quantity} />
      <StoreInControl id={`store-homebrew-${itemKey}`} itemRef={`gear:${itemKey}`} storedIn={entry.storedIn} />
      {item.desc ? (
        <CatalogProse className={combatStyles.description}>{formatProse(item.desc)}</CatalogProse>
      ) : (
        <p className={styles.hint}>{t("equipment.noItemDescription")}</p>
      )}
    </AdventuringGearCollapsibleCard>
  );
}

function MagicGearCard({
  entry,
  title,
  name,
  resolved,
  isAttuned,
}: GearCardProps & { resolved: ResolvedGearOf<"magic">; isAttuned: boolean }) {
  const { t, tEntity } = useLocale();
  const { formatMass } = useMeasurementSystem();
  const { key: itemKey, quantity } = entry;
  const item = resolved.item;
  const attuneStatus = item.requiresAttunement && (isAttuned ? t("equipment.attuned") : t("equipment.notAttuned"));
  const meta = [
    t(`equipment.rarity.${item.rarity}`),
    t(`equipment.magicItemCategory.${item.category}`),
    attunementLabel(item, t),
    attuneStatus,
  ];
  return (
    <AdventuringGearCollapsibleCard
      title={title}
      itemKey={itemKey}
      itemName={name}
      actionVisible={!item.requiresAttunement || isAttuned}
    >
      <p className={combatStyles.meta}>{meta.filter(Boolean).join(" · ")}</p>
      <p className={combatStyles.spellMetaLine}>{formatMagicItemWeight(item.weightLb, quantity, t, formatMass)}</p>
      <GearQuantityCounter itemKey={itemKey} quantity={quantity} />
      <StoreInControl id={`store-magic-${itemKey}`} itemRef={`gear:${itemKey}`} storedIn={entry.storedIn} />
      {isContainerCatalogKey(itemKey) ? <ContainerContentsPanel containerKey={itemKey} /> : null}
      <GenericVariantDescription desc={tEntity("catalog.magicItems", itemKey, "desc", item.desc)} />
    </AdventuringGearCollapsibleCard>
  );
}

function MundaneGearCard({ entry, title, name, resolved }: GearCardProps & { resolved: ResolvedGearOf<"gear"> }) {
  const { t, tEntity } = useLocale();
  const { formatMass, formatProse } = useMeasurementSystem();
  const { key: itemKey, quantity } = entry;
  const item = resolved.item;
  const abbreviations = currencyAbbreviations(t);
  const isPack = isGearPack(itemKey);
  const statsLine = isPack
    ? formatGearEntryPhysicalStats(entry, item.weightLb, abbreviations, t, formatMass)
    : formatGearPhysicalStats(item.weightLb, quantity, item.cost, abbreviations, t, formatMass);
  const structuredParts = hasStructuredGearDesc(item.desc) ? parseStructuredGearDesc(item.desc) : null;

  return (
    <AdventuringGearCollapsibleCard title={title} itemKey={itemKey} itemName={name} actionVisible>
      <p className={combatStyles.meta}>{t(`equipment.gearCategory.${item.category}`)}</p>
      <p className={combatStyles.spellMetaLine}>{statsLine}</p>
      <GearQuantityCounter itemKey={itemKey} quantity={quantity} />
      {!isContainerCatalogKey(itemKey) ? (
        <StoreInControl id={`store-gear-${itemKey}`} itemRef={`gear:${itemKey}`} storedIn={entry.storedIn} />
      ) : null}
      {isContainerCatalogKey(itemKey) ? <ContainerContentsPanel containerKey={itemKey} /> : null}
      {isPack ? <PackSuppliesCounters entry={entry} /> : null}
      {structuredParts ? <StructuredGearDescSections parts={structuredParts} t={t} /> : null}
      {!structuredParts && item.desc ? (
        <CatalogProse className={combatStyles.description}>
          {formatProse(tEntity("catalog.adventuringGear", itemKey, "desc", item.desc))}
        </CatalogProse>
      ) : null}
      {!structuredParts && !item.desc ? <p className={styles.hint}>{t("equipment.noItemDescription")}</p> : null}
    </AdventuringGearCollapsibleCard>
  );
}

function AdventuringGearDescriptionCard({
  entry,
  isAttuned,
}: {
  entry: AdventuringGearEntry;
  isAttuned: boolean;
}) {
  const { t, tEntity } = useLocale();
  const { key: itemKey, quantity } = entry;
  const resolved = resolveEquipmentPick(itemKey);
  const name = pickDisplayName(itemKey, tEntity);
  const title = quantity > 1 ? `${name} ×${quantity}` : name;
  const cardProps = { entry, title, name };

  if (!resolved) {
    return (
      <AdventuringGearCollapsibleCard title={title} itemKey={itemKey} itemName={name} actionVisible={false}>
        {isHomebrewGearKey(itemKey) ? <p className={styles.hint}>{t("equipment.homebrewUnavailable")}</p> : null}
      </AdventuringGearCollapsibleCard>
    );
  }
  if (resolved.kind === "homebrew") return <HomebrewGearCard {...cardProps} resolved={resolved} />;
  if (resolved.kind === "magic") return <MagicGearCard {...cardProps} resolved={resolved} isAttuned={isAttuned} />;
  return <MundaneGearCard {...cardProps} resolved={resolved} />;
}

export function AdventuringGearSection() {
  const { character, dispatch } = useCharacter();
  const { locale, t, tEntity } = useLocale();
  const [filterKey, setFilterKey] = useState<EquipmentPickFilter | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const catalog = mergedEquipmentPickCatalog();
  const selectedKeys = selectedAdventuringGearKeys(character.adventuringGear);
  const picked = new Set(selectedKeys);
  const attunedKeys = new Set(character.attunedMagicItemKeys);
  const availableFilters = availableEquipmentPickFilters(catalog);
  const showTypeFilter = availableFilters.length > 1;
  const filteredCatalog = filterEquipmentPickCatalog(catalog, picked, showTypeFilter ? filterKey : null);
  const localizedOptions = filteredCatalog.map((entry) => ({
    key: entry.key,
    label: entry.filterKey === "homebrew" ? entry.name : localizedCatalogEntryName(entry, tEntity),
    group: filterKey == null ? equipmentFilterLabel(entry.filterKey, t, tEntity) : undefined,
  }));
  const options = sortEquipmentPickComboboxOptionsByLabel(
    filterEquipmentPickComboboxOptionsByQuery(localizedOptions, searchQuery, locale),
    locale,
  );

  const toolbarExtra = (
    <div className={styles.gearPickerToolbar}>
      <div className={`${styles.field} ${styles.gearSearchField}`}>
        <label htmlFor="adventuring-gear-search">
          {tEntity("catalog.equipment", "", "gearSearch", "Search Items")}
        </label>
        <input
          id="adventuring-gear-search"
          type="search"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder={tEntity("catalog.equipment", "", "gearSearchPlaceholder", "Name or part of name…")}
          autoComplete="off"
        />
      </div>
      {showTypeFilter ? (
        <Combobox
          id="adventuring-gear-type-filter"
          className={styles.gearTypeFilter}
          label={t("equipment.gearTypeFilter")}
          value={filterKey}
          onChange={(key) => setFilterKey((key as EquipmentPickFilter | null) ?? null)}
          placeholder={t("equipment.allGearTypes")}
          options={availableFilters.map((key) => ({
            key,
            label: equipmentFilterLabel(key, t, tEntity),
          }))}
        />
      ) : null}
    </div>
  );

  const sortedKeys = sortEquipmentPickEntries(character.adventuringGear.map((entry) => entry.key));
  const sortOrder = new Map(sortedKeys.map((key, index) => [key, index]));
  const sortedEntries = [...character.adventuringGear].sort(
    (left, right) => (sortOrder.get(left.key) ?? 0) - (sortOrder.get(right.key) ?? 0),
  );
  return (
    <section className={styles.equipmentSection}>
      <h3>{t("equipment.adventuringGear")}</h3>
      <CappedPickList
        id="adventuring-gear-select"
        groupLabel={t("equipment.chooseAdventuringGear", { count: selectedKeys.length })}
        comboboxLabel={t("equipment.gearItem")}
        options={options}
        selectedKeys={selectedKeys}
        onAdd={(itemKey) => dispatch({ type: "ADD_ADVENTURING_GEAR", itemKey })}
        onRemove={(itemKey) => dispatch({ type: "REMOVE_ADVENTURING_GEAR", itemKey })}
        showSelectedList={false}
        renderSelected={(key) => pickDisplayName(key, tEntity)}
        removeConfirmName={(key) => pickDisplayName(key, tEntity)}
        toolbarExtra={toolbarExtra}
      />
      {character.adventuringGear.length > 0 ? (
        <CollapsiblePane title={t("equipment.adventuringGearDescriptions")}>
          <div className={combatStyles.cards}>
            {sortedEntries.map((entry) => (
              <AdventuringGearDescriptionCard
                key={entry.key}
                entry={entry}
                isAttuned={attunedKeys.has(entry.key)}
              />
            ))}
          </div>
        </CollapsiblePane>
      ) : (
        <p className={styles.hint}>{t("equipment.noAdventuringGear")}</p>
      )}
    </section>
  );
}
