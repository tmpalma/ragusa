import { useMemo } from "react";
import { CLASSES, findByKey } from "../../data";
import type { SpellPickLimits } from "../../domain/spellSelection";
import {
  allSpellbookKeys,
  cantripPickOptionsForClass,
  cantripPicksForClass,
  preparedSpellPickOptions,
  spellbookListKeys,
  filterOwnedSpellPickOptions,
  spellPicksForClass,
  spellbookPicksForClass,
  spellbookRemoveAction,
  subclassKeyForClass,
  subclassSpellbookPickOptions,
  wizardSpellbookDisplayKeys,
  wizardProgressionSpellbookKeys,
  wizardCopiedSpellbookKeys,
} from "../../domain/spellSelection";
import type { SpellcastingSummary } from "../../domain/spellcasting";
import { grantSpellcastingEffect } from "../../domain/spellcasting";
import {
  findSubclass,
  subclassSpellbookPickCount,
  subclassSpellbookPickGrants,
} from "../../domain/subclasses";
import { useLocale } from "../../i18n/LocaleContext";
import type { Character, CharacterAction } from "../../state/characterState";
import { SpellCappedPickList } from "./SpellCappedPickList";
import { WizardSpellbookSection } from "./WizardSpellbookSection";
import { WarlockPactSpellBlocks } from "./WarlockSpellSections";
import { classSpellPickSectionHasContent } from "./classSpellPickSectionContent";
import styles from "./Spells.module.css";

export interface ClassSpellPickSectionProps {
  character: Character;
  classKey: string;
  classLevel: number;
  limits: SpellPickLimits;
  summary: SpellcastingSummary;
  ownedSpellKeys: Set<string>;
  dispatch: React.Dispatch<CharacterAction>;
  isMulticlass: boolean;
}

type PickKind = "cantrip" | "spell" | "spellbook";

const PICK_ACTION_TYPES = {
  cantrip: {
    add: ["ADD_CLASS_CANTRIP_PICK", "ADD_CANTRIP_PICK"],
    remove: ["REMOVE_CLASS_CANTRIP_PICK", "REMOVE_CANTRIP_PICK"],
  },
  spell: {
    add: ["ADD_CLASS_SPELL_PICK", "ADD_SPELL_PICK"],
    remove: ["REMOVE_CLASS_SPELL_PICK", "REMOVE_SPELL_PICK"],
  },
  spellbook: {
    add: ["ADD_CLASS_SPELLBOOK_PICK", "ADD_SPELLBOOK_PICK"],
    remove: ["REMOVE_CLASS_SPELLBOOK_PICK", "REMOVE_SPELLBOOK_PICK"],
  },
} as const;

/** The per-class action for a multiclass character, or the single-class action otherwise. */
function classPickAction(
  kind: PickKind,
  op: "add" | "remove",
  classKey: string,
  isMulticlass: boolean,
  spellKey: string,
): CharacterAction {
  const [perClassType, singleClassType] = PICK_ACTION_TYPES[kind][op];
  return isMulticlass ? { type: perClassType, classKey, spellKey } : { type: singleClassType, spellKey };
}

/** Every spell in the spellbook: this class's picks when multiclassed, else all spellbook lists. */
function knownSpellbookKeys(character: Character, classKey: string, isMulticlass: boolean): string[] {
  if (isMulticlass) return spellbookPicksForClass(character, classKey);
  return allSpellbookKeys({
    spellbookPicks: character.spellbookPicks,
    spellbookExtraPicks: character.spellbookExtraPicks,
    subclassSpellbookPicks: character.subclassSpellbookPicks,
  });
}

function ClassWizardSpellbook({
  character,
  classKey,
  classLevel,
  limits,
  spellbookOptions,
  selectedSpellbookPicks,
  dispatch,
  pickHandlers,
}: {
  character: Character;
  classKey: string;
  classLevel: number;
  limits: SpellPickLimits;
  spellbookOptions: string[];
  selectedSpellbookPicks: string[];
  dispatch: React.Dispatch<CharacterAction>;
  pickHandlers: (kind: PickKind) => { onAdd: (spellKey: string) => void; onRemove: (spellKey: string) => void };
}) {
  const { t, tGlossary } = useLocale();
  const subclassData = findSubclass(classKey, subclassKeyForClass(character, classKey));
  const subclassSpellbookMax = subclassSpellbookPickCount(subclassData, classLevel);
  const subclassSpellbookGrants = subclassSpellbookPickGrants(subclassData, classLevel);
  const subclassSpellbookSchool = subclassSpellbookGrants[0]?.school;
  const subclassSpellbookAllowed = subclassSpellbookGrants.flatMap((grant) =>
    subclassSpellbookPickOptions(classKey, grant.school, grant.maxSpellLevel, classLevel),
  );
  const displayKeys = wizardSpellbookDisplayKeys(character, classKey);

  return (
    <WizardSpellbookSection
      id={`wizard-spellbook-${classKey}`}
      progressionSpellKeys={wizardProgressionSpellbookKeys(character, classKey)}
      copiedSpellKeys={wizardCopiedSpellbookKeys(character)}
      copyOptions={spellbookOptions}
      copyExcludeKeys={displayKeys}
      onCopyAdd={(spellKey) => dispatch({ type: "ADD_SPELLBOOK_EXTRA_PICK", spellKey })}
      onRemove={(spellKey) => {
        const action = spellbookRemoveAction(character, spellKey, classKey);
        if (action) dispatch(action);
      }}
      knownSpellsPicker={
        limits.spellbookSlots > 0 ? (
          <SpellCappedPickList
            id={`spellbook-pick-select-${classKey}`}
            showSelectedList={false}
            groupLabel={t("spells.chooseSpellbook", {
              count: selectedSpellbookPicks.length,
              max: limits.spellbookSlots,
            })}
            comboboxLabel={t("spells.spell")}
            allowedOptions={spellbookOptions}
            selectedKeys={selectedSpellbookPicks}
            maxCount={limits.spellbookSlots}
            excludeKeys={displayKeys}
            {...pickHandlers("spellbook")}
          />
        ) : null
      }
      subclassSavantPicker={
        subclassSpellbookMax > 0 ? (
          <SpellCappedPickList
            id={`subclass-spellbook-pick-select-${classKey}`}
            showSelectedList={false}
            groupLabel={t("spells.chooseSubclassSpellbook", {
              school: subclassSpellbookSchool
                ? tGlossary("spellSchool", subclassSpellbookSchool)
                : subclassSpellbookSchool ?? "",
              count: character.subclassSpellbookPicks.length,
              max: subclassSpellbookMax,
            })}
            comboboxLabel={t("spells.spell")}
            allowedOptions={subclassSpellbookAllowed}
            selectedKeys={character.subclassSpellbookPicks}
            maxCount={subclassSpellbookMax}
            excludeKeys={displayKeys}
            onAdd={(spellKey) => dispatch({ type: "ADD_SUBCLASS_SPELLBOOK_PICK", spellKey })}
            onRemove={(spellKey) => dispatch({ type: "REMOVE_SUBCLASS_SPELLBOOK_PICK", spellKey })}
          />
        ) : null
      }
    />
  );
}

function ClassSpellSectionHeading({
  classKey,
  classLevel,
  isMulticlass,
}: {
  classKey: string;
  classLevel: number;
  isMulticlass: boolean;
}) {
  const { t, tEntity } = useLocale();
  const classLabel = tEntity("catalog.classes", classKey, "name", findByKey(CLASSES, classKey)?.name ?? classKey);
  return (
    <p className={isMulticlass ? styles.multiclassClassHeading : styles.groupLabel}>
      {isMulticlass
        ? t("spells.classAtLevel", { className: classLabel, level: classLevel })
        : t("spells.classSpellSection", { className: classLabel })}
    </p>
  );
}

export function ClassSpellPickSection({
  character,
  classKey,
  classLevel,
  limits,
  summary,
  ownedSpellKeys,
  dispatch,
  isMulticlass,
}: ClassSpellPickSectionProps) {
  const { t } = useLocale();

  const classData = findByKey(CLASSES, classKey);
  const subclassKey = subclassKeyForClass(character, classKey);
  const subclassData = findSubclass(classKey, subclassKey);
  const listMode = limits.listMode ?? classData?.spellProgression?.listMode ?? null;
  const isWizard = listMode === "spellbook";

  const selectedSpellPicks = spellPicksForClass(character, classKey);
  const selectedSpellbookPicks = isMulticlass
    ? spellbookPicksForClass(character, classKey)
    : character.spellbookPicks;
  const selectedCantripPicks = cantripPicksForClass(character, classKey);

  const spellbookOptions = useMemo(
    () =>
      filterOwnedSpellPickOptions(
        spellbookListKeys(classData ?? null, classLevel, subclassData),
        ownedSpellKeys,
        selectedSpellbookPicks,
      ),
    [classData, classLevel, subclassData, ownedSpellKeys, selectedSpellbookPicks],
  );

  const spellbookKnownKeys = useMemo(
    () => knownSpellbookKeys(character, classKey, isMulticlass),
    [character, classKey, isMulticlass],
  );

  const preparedOptions = useMemo(
    () =>
      filterOwnedSpellPickOptions(
        isWizard ? spellbookKnownKeys : preparedSpellPickOptions(classKey, classLevel, subclassKey),
        ownedSpellKeys,
        isWizard ? [...selectedSpellPicks, ...spellbookKnownKeys] : selectedSpellPicks,
      ),
    [classKey, classLevel, isWizard, ownedSpellKeys, selectedSpellPicks, spellbookKnownKeys, subclassKey],
  );

  const cantripOptions = useMemo(
    () =>
      filterOwnedSpellPickOptions(
        cantripPickOptionsForClass(classKey, classLevel, character),
        ownedSpellKeys,
        selectedCantripPicks,
      ),
    [classKey, classLevel, character, ownedSpellKeys, selectedCantripPicks],
  );

  const hasSubclassSpellcasting = grantSpellcastingEffect(subclassData, classLevel) != null;
  if (!classSpellPickSectionHasContent(limits, summary, listMode, hasSubclassSpellcasting)) return null;

  const pickHandlers = (kind: PickKind) => ({
    onAdd: (spellKey: string) => dispatch(classPickAction(kind, "add", classKey, isMulticlass, spellKey)),
    onRemove: (spellKey: string) => dispatch(classPickAction(kind, "remove", classKey, isMulticlass, spellKey)),
  });
  const showCantripPicker = limits.cantripSlots > 0 && isMulticlass;
  const spellPickLabelKey = listMode === "known" ? "spells.chooseKnown" : "spells.choosePrepared";

  return (
    <div className={isMulticlass ? styles.multiclassClassSection : styles.pickerGroup}>
      <ClassSpellSectionHeading classKey={classKey} classLevel={classLevel} isMulticlass={isMulticlass} />

      {isMulticlass && classKey === "warlock" ? <WarlockPactSpellBlocks embedded /> : null}

      {showCantripPicker ? (
        <SpellCappedPickList
          id={`cantrip-pick-select-${classKey}`}
          groupLabel={t("spells.chooseCantrips", {
            count: selectedCantripPicks.length,
            max: limits.cantripSlots,
          })}
          comboboxLabel={t("spells.cantrip")}
          allowedOptions={cantripOptions}
          selectedKeys={selectedCantripPicks}
          maxCount={limits.cantripSlots}
          {...pickHandlers("cantrip")}
        />
      ) : null}

      {isWizard && showCantripPicker ? <div className={styles.spellPickerSpacer} aria-hidden="true" /> : null}

      {isWizard ? (
        <ClassWizardSpellbook
          character={character}
          classKey={classKey}
          classLevel={classLevel}
          limits={limits}
          spellbookOptions={spellbookOptions}
          selectedSpellbookPicks={selectedSpellbookPicks}
          dispatch={dispatch}
          pickHandlers={pickHandlers}
        />
      ) : null}

      {isWizard && limits.spellSlots > 0 ? <div className={styles.spellPickerSpacer} aria-hidden="true" /> : null}

      {limits.spellSlots > 0 ? (
        <SpellCappedPickList
          id={`spell-pick-select-${classKey}`}
          groupLabel={t(spellPickLabelKey, { count: selectedSpellPicks.length, max: limits.spellSlots })}
          comboboxLabel={t("spells.spell")}
          allowedOptions={preparedOptions}
          selectedKeys={selectedSpellPicks}
          maxCount={limits.spellSlots}
          stackedAddRow
          levelFilterClassName={`${styles.alwaysPreparedLevelFilter} ${styles.knownPreparedLevelFilterSpacer}`}
          {...pickHandlers("spell")}
        />
      ) : null}
    </div>
  );
}
