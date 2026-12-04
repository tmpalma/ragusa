import { CLASSES, findByKey } from "../../data";
import { resolveCombatSpellRange } from "../../domain/spellCombat";
import type { PerClassSpellcasting } from "../../domain/spellcasting";
import {
  cantripPicksForClass,
  findSpellByKey,
  spellbookRemoveAction,
  spellPicksForClass,
  wizardCopiedSpellbookKeys,
  wizardProgressionSpellbookKeys,
  type CharacterSpellEntry,
  type SpellPickLimits,
} from "../../domain/spellSelection";
import { useLocale } from "../../i18n/LocaleContext";
import { useMeasurementSystem } from "../../platform/measurementSystem";
import { useCharacter } from "../../state/CharacterContext";
import { CatalogProse } from "../CatalogProse";
import { CollapsiblePane } from "../CollapsiblePane";
import { ResourceCounter } from "../combat/ResourceCounter";
import combatStyles from "../combat/Combat.module.css";
import { ConfirmRemoveButton } from "../confirm/ConfirmRemoveButton";
import sheetStyles from "../sheet/Sheet.module.css";
import { ClassSpellPickSection } from "./ClassSpellPickSection";
import { SpellCappedPickList } from "./SpellCappedPickList";
import { SpellCastControl } from "./SpellCastControl";
import { SpellcastingStatsSection } from "./SpellcastingStatsSection";
import styles from "./Spells.module.css";
import type { SingleClassSpellPicks } from "./useSpellsViewModel";
import { WarlockPactSpellBlocks } from "./WarlockSpellSections";
import { WizardSpellbookSection } from "./WizardSpellbookSection";

type TEntity = ReturnType<typeof useLocale>["tEntity"];

function spellLabel(spellKey: string, tEntity: TEntity): string {
  const spell = findSpellByKey(spellKey);
  return tEntity("catalog.spells", spellKey, "name", spell?.name ?? spellKey);
}

/** Hints for characters with no class, no spellcasting, or spellcasting at a later level. */
export function SpellsStatusHints({
  hasCastingClasses,
  hasFeatSpells,
  hasSubclassSpellcasting,
}: {
  hasCastingClasses: boolean;
  hasFeatSpells: boolean;
  hasSubclassSpellcasting: boolean;
}) {
  const { character, derived } = useCharacter();
  const { t } = useLocale();
  const { spellcasting, classData } = derived;
  if (!character.classKey) return <p className={sheetStyles.hint}>{t("spells.chooseClass")}</p>;
  if (spellcasting || hasCastingClasses || hasSubclassSpellcasting || !classData) return null;
  if (classData.casterType !== "NONE") {
    return (
      <p className={sheetStyles.hint}>
        {t("spells.spellcastingLater", { level: classData.spellcastingGainedAtLevel ?? 2 })}
      </p>
    );
  }
  return hasFeatSpells ? null : <p className={sheetStyles.hint}>{t("spells.nonCaster")}</p>;
}

function ClassSpellcastingStats({
  classKey,
  summary,
  limits,
  isMulticlass,
  unionCantripCount,
}: {
  classKey: string;
  summary: NonNullable<PerClassSpellcasting["summary"]>;
  limits: SpellPickLimits | undefined;
  isMulticlass: boolean;
  unionCantripCount: number;
}) {
  const { character } = useCharacter();
  const { tEntity } = useLocale();
  const classData = findByKey(CLASSES, classKey);
  const listMode = limits?.listMode ?? summary.listMode ?? classData?.spellProgression?.listMode ?? null;
  const cantripMax = isMulticlass ? (limits?.cantripSlots ?? summary.cantripsKnown) : summary.cantripsKnown;
  const cantripCount = isMulticlass ? cantripPicksForClass(character, classKey).length : unionCantripCount;
  const spellPickCount = isMulticlass
    ? spellPicksForClass(character, classKey).length
    : character.spellPicks.length;
  return (
    <SpellcastingStatsSection
      classDisplayName={tEntity("catalog.classes", classKey, "name", classData?.name ?? classKey)}
      summary={summary}
      cantripCount={cantripCount}
      cantripMax={cantripMax}
      spellPickCount={spellPickCount}
      spellPickMax={summary.spellsPreparedOrKnown}
      listMode={listMode}
    />
  );
}

/** Spellcasting stats for each casting class. */
export function CastingClassStatsList({
  castingClasses,
  limitsByClass,
  singleClassLimits,
  isMulticlass,
  unionCantripCount,
}: {
  castingClasses: PerClassSpellcasting[];
  limitsByClass: Record<string, SpellPickLimits>;
  singleClassLimits: SpellPickLimits;
  isMulticlass: boolean;
  unionCantripCount: number;
}) {
  return castingClasses.map(({ classKey, summary }) =>
    summary ? (
      <ClassSpellcastingStats
        key={classKey}
        classKey={classKey}
        summary={summary}
        limits={isMulticlass ? limitsByClass[classKey] : singleClassLimits}
        isMulticlass={isMulticlass}
        unionCantripCount={unionCantripCount}
      />
    ) : null,
  );
}

/** Remaining Spellcasting slots per spell level. */
export function SpellSlotsSection({ poolClassName }: { poolClassName: string }) {
  const { character, derived, dispatch } = useCharacter();
  const { t } = useLocale();
  const slots = derived.spellcasting?.slotsByLevel ?? {};
  const slotLevels = Object.keys(slots)
    .map(Number)
    .sort((a, b) => a - b);
  if (slotLevels.length === 0) return null;
  return (
    <section className={`${styles.section} ${styles.spellSlotsSection}`}>
      <h3>{t("spells.spellcastingSlots", { className: poolClassName })}</h3>
      <div className={combatStyles.statRow}>
        {slotLevels.map((spellLevel) => {
          const maxSlots = slots[spellLevel] ?? 0;
          return (
            <ResourceCounter
              key={spellLevel}
              id={`spell-slots-level-${spellLevel}`}
              label={t("spells.nthLevelSlots", { level: spellLevel })}
              current={character.spellSlotRemaining[spellLevel] ?? maxSlots}
              max={maxSlots}
              decreaseLabel={t("spells.decreaseNthSlot", { level: spellLevel })}
              increaseLabel={t("spells.increaseNthSlot", { level: spellLevel })}
              currentLabel={t("spells.currentNthSlots", { level: spellLevel })}
              onChange={(value) => dispatch({ type: "SET_SPELL_SLOT_REMAINING", spellLevel, value })}
            />
          );
        })}
      </div>
    </section>
  );
}

/** Per-class spell pick sections for a multiclass character. */
export function MulticlassSpellPickSections({
  castingClasses,
  limitsByClass,
  ownedSpellKeys,
}: {
  castingClasses: PerClassSpellcasting[];
  limitsByClass: Record<string, SpellPickLimits>;
  ownedSpellKeys: Set<string>;
}) {
  const { character, dispatch } = useCharacter();
  return (
    <section className={`${styles.section} ${styles.multiclassClassBlocksSection}`}>
      {castingClasses.map(({ classKey, classLevel, summary }) => {
        const limits = limitsByClass[classKey];
        if (!summary || !limits) return null;
        return (
          <ClassSpellPickSection
            key={classKey}
            character={character}
            classKey={classKey}
            classLevel={classLevel}
            limits={limits}
            summary={summary}
            ownedSpellKeys={ownedSpellKeys}
            dispatch={dispatch}
            isMulticlass
          />
        );
      })}
    </section>
  );
}

function CantripPicker({
  id,
  max,
  picks,
  unionCantrips,
}: {
  id: string;
  max: number;
  picks: SingleClassSpellPicks;
  unionCantrips: string[];
}) {
  const { dispatch } = useCharacter();
  const { t } = useLocale();
  return (
    <div className={styles.pickerGroup}>
      <SpellCappedPickList
        id={id}
        groupLabel={t("spells.chooseCantrips", { count: unionCantrips.length, max })}
        comboboxLabel={t("spells.cantrip")}
        allowedOptions={picks.cantripOptions}
        selectedKeys={unionCantrips}
        maxCount={max}
        onAdd={(spellKey) => dispatch({ type: "ADD_CANTRIP_PICK", spellKey })}
        onRemove={(spellKey) => dispatch({ type: "REMOVE_CANTRIP_PICK", spellKey })}
      />
    </div>
  );
}

function SubclassSpellbookPicker({ picks }: { picks: SingleClassSpellPicks }) {
  const { character, dispatch } = useCharacter();
  const { t, tGlossary } = useLocale();
  const school = picks.subclassSpellbookSchool;
  return (
    <SpellCappedPickList
      id="subclass-spellbook-pick-select"
      showSelectedList={false}
      groupLabel={t("spells.chooseSubclassSpellbook", {
        school: school ? tGlossary("spellSchool", school) : school ?? "",
        count: character.subclassSpellbookPicks.length,
        max: picks.subclassSpellbookMax,
      })}
      comboboxLabel={t("spells.spell")}
      allowedOptions={picks.subclassSpellbookAllowed}
      selectedKeys={character.subclassSpellbookPicks}
      maxCount={picks.subclassSpellbookMax}
      excludeKeys={picks.spellbookKnownKeys}
      onAdd={(spellKey) => dispatch({ type: "ADD_SUBCLASS_SPELLBOOK_PICK", spellKey })}
      onRemove={(spellKey) => dispatch({ type: "REMOVE_SUBCLASS_SPELLBOOK_PICK", spellKey })}
    />
  );
}

function SpellbookKnownSpellsPicker({ picks }: { picks: SingleClassSpellPicks }) {
  const { character, dispatch } = useCharacter();
  const { t } = useLocale();
  return (
    <SpellCappedPickList
      id="spellbook-pick-select"
      showSelectedList={false}
      groupLabel={t("spells.chooseSpellbook", {
        count: character.spellbookPicks.length,
        max: picks.limits.spellbookSlots,
      })}
      comboboxLabel={t("spells.spell")}
      allowedOptions={picks.spellbookOptions}
      selectedKeys={character.spellbookPicks}
      maxCount={picks.limits.spellbookSlots}
      excludeKeys={picks.spellbookKnownKeys}
      onAdd={(spellKey) => dispatch({ type: "ADD_SPELLBOOK_PICK", spellKey })}
      onRemove={(spellKey) => dispatch({ type: "REMOVE_SPELLBOOK_PICK", spellKey })}
    />
  );
}

function WizardSpellbook({ picks }: { picks: SingleClassSpellPicks }) {
  const { character, dispatch } = useCharacter();
  return (
    <WizardSpellbookSection
      id="wizard-spellbook"
      progressionSpellKeys={
        character.classKey ? wizardProgressionSpellbookKeys(character, character.classKey) : []
      }
      copiedSpellKeys={wizardCopiedSpellbookKeys(character)}
      copyOptions={picks.spellbookOptions}
      copyExcludeKeys={picks.spellbookKnownKeys}
      onCopyAdd={(spellKey) => dispatch({ type: "ADD_SPELLBOOK_EXTRA_PICK", spellKey })}
      onRemove={(spellKey) => {
        const action = spellbookRemoveAction(character, spellKey, character.classKey);
        if (action) dispatch(action);
      }}
      knownSpellsPicker={picks.limits.spellbookSlots > 0 ? <SpellbookKnownSpellsPicker picks={picks} /> : null}
      subclassSavantPicker={picks.subclassSpellbookMax > 0 ? <SubclassSpellbookPicker picks={picks} /> : null}
    />
  );
}

function PreparedSpellPicker({ picks }: { picks: SingleClassSpellPicks }) {
  const { character, dispatch } = useCharacter();
  const { t } = useLocale();
  const labelKey = picks.listMode === "known" ? "spells.chooseKnown" : "spells.choosePrepared";
  return (
    <div className={styles.pickerGroup}>
      <SpellCappedPickList
        id="spell-pick-select"
        groupLabel={t(labelKey, { count: character.spellPicks.length, max: picks.limits.spellSlots })}
        comboboxLabel={t("spells.spell")}
        allowedOptions={picks.preparedOptions}
        selectedKeys={character.spellPicks}
        maxCount={picks.limits.spellSlots}
        stackedAddRow
        levelFilterClassName={`${styles.alwaysPreparedLevelFilter} ${styles.knownPreparedLevelFilterSpacer}`}
        onAdd={(spellKey) => dispatch({ type: "ADD_SPELL_PICK", spellKey })}
        onRemove={(spellKey) => dispatch({ type: "REMOVE_SPELL_PICK", spellKey })}
      />
    </div>
  );
}

function SpellPickerSpacer() {
  return <div className={styles.spellPickerSpacer} aria-hidden="true" />;
}

/** Class pickers shown when the single class has its own spell list. */
function SingleClassClassPickers({ picks, unionCantrips }: { picks: SingleClassSpellPicks; unionCantrips: string[] }) {
  const showInlineCantrips = !picks.showCantripUnionPicker && picks.limits.cantripSlots > 0;
  return (
    <>
      {showInlineCantrips ? (
        <CantripPicker
          id="cantrip-pick-select-inline"
          max={picks.limits.cantripSlots}
          picks={picks}
          unionCantrips={unionCantrips}
        />
      ) : null}
      {picks.isWizard && (picks.showCantripUnionPicker || showInlineCantrips) ? <SpellPickerSpacer /> : null}
      {picks.isWizard ? <WizardSpellbook picks={picks} /> : null}
      {picks.isWizard && picks.limits.spellSlots > 0 ? <SpellPickerSpacer /> : null}
      {picks.limits.spellSlots > 0 ? <PreparedSpellPicker picks={picks} /> : null}
    </>
  );
}

/** Warlock pact blocks plus cantrip and spell pickers for a single-class caster. */
export function SingleClassSpellChoices({
  picks,
  unionCantrips,
  isSingleClassWarlock,
}: {
  picks: SingleClassSpellPicks;
  unionCantrips: string[];
  isSingleClassWarlock: boolean;
}) {
  return (
    <section className={`${styles.section} ${styles.classSpellcastingSection}`}>
      {isSingleClassWarlock ? <WarlockPactSpellBlocks embedded /> : null}
      {picks.showCantripUnionPicker ? (
        <CantripPicker id="cantrip-pick-select" max={picks.cantripMax} picks={picks} unionCantrips={unionCantrips} />
      ) : null}
      {picks.showPickers ? <SingleClassClassPickers picks={picks} unionCantrips={unionCantrips} /> : null}
    </section>
  );
}

/** Plain list of granted spells, for characters without class spell pickers. */
export function GrantedSpellsList({ spellKeys }: { spellKeys: string[] }) {
  const { t, tEntity } = useLocale();
  return (
    <section className={styles.section}>
      <h3>{t("spells.grantedSpells")}</h3>
      <ul className={styles.grantedList}>
        {spellKeys.map((spellKey) => (
          <li key={spellKey}>{spellLabel(spellKey, tEntity)}</li>
        ))}
      </ul>
    </section>
  );
}

function SpellDescriptionCard({
  entry,
  hasSpellSniper,
  onRemove,
}: {
  entry: CharacterSpellEntry;
  hasSpellSniper: boolean;
  onRemove: (entry: CharacterSpellEntry) => void;
}) {
  const { t, tEntity } = useLocale();
  const { formatProse } = useMeasurementSystem();
  const spell = findSpellByKey(entry.spellKey);
  const label = spellLabel(entry.spellKey, tEntity);
  const removable = entry.source === "alwaysPrepared" || entry.pickKind || entry.classFeatureSpellPick;
  return (
    <CollapsiblePane
      variant="nested"
      defaultOpen={false}
      title={label}
      summaryActions={
        removable ? (
          <ConfirmRemoveButton
            className={styles.spellDescRemove}
            stopPropagation
            itemName={label}
            onConfirm={() => onRemove(entry)}
          />
        ) : undefined
      }
    >
      {entry.locked ? <p className={combatStyles.meta}>{t("spells.alwaysAvailable")}</p> : null}
      <p className={combatStyles.meta}>{spellMetaLine(entry.spellKey, hasSpellSniper, t, formatProse)}</p>
      <CatalogProse className={combatStyles.description}>
        {formatProse(tEntity("catalog.spells", entry.spellKey, "desc", spell?.desc ?? ""))}
      </CatalogProse>
      {spell?.effectOptions?.map((option) => (
        <p key={option.key} className={combatStyles.description}>
          <strong>{option.name}.</strong> <CatalogProse variant="inline">{formatProse(option.desc)}</CatalogProse>
        </p>
      ))}
      {spell && spell.level >= 1 ? <SpellCastControl spellKey={entry.spellKey} spellName={label} /> : null}
    </CollapsiblePane>
  );
}

function spellMetaLine(
  spellKey: string,
  hasSpellSniper: boolean,
  t: ReturnType<typeof useLocale>["t"],
  formatProse: (text: string) => string,
): string {
  const spell = findSpellByKey(spellKey);
  if (!spell) return "";
  const levelLabel = spell.level === 0 ? t("spells.cantrip") : t("spells.spellLevel", { level: spell.level });
  const ritual = spell.ritual ? ` · ${t("spells.ritual")}` : "";
  const concentration = spell.concentration ? t("spells.concentrationMark") : "";
  const range = formatProse(resolveCombatSpellRange(spell.range, spell.desc, hasSpellSniper));
  return `${levelLabel} · ${spell.school} · ${spell.castingTime} · ${range} · ${spell.components} · ${spell.duration}${concentration}${ritual}`;
}

/** Collapsible spell descriptions, one pane per spell level. */
export function SpellDescriptionsSection({
  spellsByLevel,
  hasSpellSniper,
  onRemove,
}: {
  spellsByLevel: [number, CharacterSpellEntry[]][];
  hasSpellSniper: boolean;
  onRemove: (entry: CharacterSpellEntry) => void;
}) {
  const { t } = useLocale();
  return (
    <section className={styles.section}>
      <h3>{t("spells.descriptions")}</h3>
      {spellsByLevel.map(([level, entries]) => (
        <CollapsiblePane
          key={level}
          defaultOpen={false}
          title={level === 0 ? t("spells.levelPaneCantrips") : t("spells.levelPaneSpells", { level })}
        >
          <div className={combatStyles.cards}>
            {entries.map((entry) => (
              <SpellDescriptionCard
                key={entry.spellKey}
                entry={entry}
                hasSpellSniper={hasSpellSniper}
                onRemove={onRemove}
              />
            ))}
          </div>
        </CollapsiblePane>
      ))}
    </section>
  );
}
