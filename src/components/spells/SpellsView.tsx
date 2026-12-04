import { useMemo } from "react";
import { SPELLS } from "../../data";
import type { CharacterSpellEntry } from "../../domain/spellSelection";
import { useLocale } from "../../i18n/LocaleContext";
import { useCharacter } from "../../state/CharacterContext";
import { CollapsiblePane } from "../CollapsiblePane";
import { PaneHeader, PaneRestActions } from "../rest/PaneRestActions";
import sheetStyles from "../sheet/Sheet.module.css";
import { AlwaysPreparedSpellsSection } from "./AlwaysPreparedSpellsSection";
import { ConcentrationSection } from "./ConcentrationSection";
import { FeatSpellcastingSection } from "./FeatSpellcastingSection";
import { RitualSpellsSection } from "./RitualSpellsSection";
import { FontOfMagicSection, MetamagicSection } from "./SorcererSpellSections";
import styles from "./Spells.module.css";
import {
  CastingClassStatsList,
  GrantedSpellsList,
  MulticlassSpellPickSections,
  SingleClassSpellChoices,
  SpellDescriptionsSection,
  SpellSlotsSection,
  SpellsStatusHints,
} from "./SpellsViewSections";
import { multiclassHasSpellPickContent, removeSpellEntryAction, spellSlotPoolClassNames } from "./spellsViewModel";
import { useGlobalFeatSpellcasting, useSingleClassSpellPicks, useSpellCollections } from "./useSpellsViewModel";

export function SpellsView() {
  const { character, derived, dispatch } = useCharacter();
  const { t, tEntity } = useLocale();
  const { spellcasting } = derived;
  const spells = useSpellCollections();
  const { classLevels, isMulticlass, castingClasses, limitsByClass, unionCantrips, grantedSpells } = spells;
  const picks = useSingleClassSpellPicks({
    isMulticlass,
    classLevels,
    ownedSpellKeys: spells.ownedSpellKeys,
    unionCantrips,
  });
  const featSpellcasting = useGlobalFeatSpellcasting(spells.activeFeatKeys, spells.featChoicesFor);

  const ritualCasterSpellKeys = useMemo(
    () => grantedSpells.filter((entry) => entry.featKey === "ritual-caster").map((entry) => entry.spellKey),
    [grantedSpells],
  );
  const spellSlotPoolClassName = useMemo(
    () =>
      spellSlotPoolClassNames(classLevels, character.subclassByClass, (classKey, classData) =>
        tEntity("catalog.classes", classKey, "name", classData?.name ?? classKey),
      ),
    [classLevels, character.subclassByClass, tEntity],
  );

  const showMulticlassClassSections = isMulticlass && castingClasses.length > 0;
  const isSingleClassWarlock = !isMulticlass && character.classKey === "warlock";
  const showKnownPreparedSpellsHeader = useMemo(
    () =>
      isMulticlass
        ? multiclassHasSpellPickContent(character, castingClasses, limitsByClass)
        : Boolean(spellcasting && (picks.showChoices || isSingleClassWarlock)),
    [isMulticlass, castingClasses, limitsByClass, character, spellcasting, picks.showChoices, isSingleClassWarlock],
  );
  const hasClassPickers = picks.showPickers || showMulticlassClassSections;

  function removeCharacterSpellEntry(entry: CharacterSpellEntry) {
    const action = removeSpellEntryAction(character, classLevels, isMulticlass, entry);
    if (action) dispatch(action);
  }

  return (
    <div className={sheetStyles.pane} role="tabpanel" id="panel-spells" aria-labelledby="tab-spells">
      <PaneHeader title={t("spells.title")} actions={<PaneRestActions />} />

      <SpellsStatusHints
        hasCastingClasses={castingClasses.length > 0}
        hasFeatSpells={grantedSpells.some((entry) => entry.source === "feat")}
        hasSubclassSpellcasting={picks.hasSubclassSpellcasting}
      />

      <CastingClassStatsList
        castingClasses={castingClasses}
        limitsByClass={limitsByClass}
        singleClassLimits={picks.limits}
        isMulticlass={isMulticlass}
        unionCantripCount={unionCantrips.length}
      />

      <SpellSlotsSection poolClassName={spellSlotPoolClassName} />

      <ConcentrationSection spellKeys={spells.concentrationSpellKeys} />

      <RitualSpellsSection spellKeys={spells.ritualSpellKeys} />

      {showKnownPreparedSpellsHeader ? (
        <section className={`${styles.section} ${styles.knownPreparedSpellsSection}`}>
          <CollapsiblePane
            defaultOpen={false}
            title={<h3 className={styles.knownPreparedSpellsTitle}>{t("spells.knownPreparedSpells")}</h3>}
          >
            {showMulticlassClassSections ? (
              <MulticlassSpellPickSections
                castingClasses={castingClasses}
                limitsByClass={limitsByClass}
                ownedSpellKeys={spells.ownedSpellKeys}
              />
            ) : null}
            {!showMulticlassClassSections && spellcasting ? (
              <SingleClassSpellChoices
                picks={picks}
                unionCantrips={unionCantrips}
                isSingleClassWarlock={isSingleClassWarlock}
              />
            ) : null}
          </CollapsiblePane>
        </section>
      ) : null}

      <FeatSpellcastingSection
        activeFeatKeys={spells.activeFeatKeys}
        featChoicesFor={spells.featChoicesFor}
        globalFeatSpellcastingEntries={featSpellcasting.entries}
        globalFeatSpellUseTrackers={featSpellcasting.useTrackers}
        hasRitualCaster={spells.hasRitualCaster}
        ritualCasterSpellKeys={ritualCasterSpellKeys}
      />

      <FontOfMagicSection />
      <MetamagicSection />

      <AlwaysPreparedSpellsSection />

      {grantedSpells.length > 0 && !hasClassPickers ? (
        <GrantedSpellsList spellKeys={grantedSpells.map((entry) => entry.spellKey)} />
      ) : null}

      {spells.characterSpells.length > 0 ? (
        <SpellDescriptionsSection
          spellsByLevel={spells.spellsByLevel}
          hasSpellSniper={spells.activeFeatKeys.includes("spell-sniper")}
          onRemove={removeCharacterSpellEntry}
        />
      ) : null}
      {spells.characterSpells.length === 0 && character.classKey && (spellcasting || grantedSpells.length > 0) ? (
        <p className={sheetStyles.hint}>{t("spells.noSpellsSelected")}</p>
      ) : null}

      {SPELLS.length === 0 ? <p className={sheetStyles.hint}>{t("spells.catalogMissing")}</p> : null}
    </div>
  );
}
