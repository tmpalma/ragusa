import type {
  buildClassFeatureCards,
  buildMasteryRiderCards,
  buildWeaponMasteryEmptyPrompt,
} from "../../domain/classFeatures";
import { darkOnesBlessingTempHp } from "../../domain/classFeatures";
import type { buildFeatSpecialFeatureCards } from "../../domain/featEffects";
import { formatSpeciesFeatureCombatTitle, type buildSpeciesFeatureCards } from "../../domain/speciesFeatures";
import { useLocale } from "../../i18n/LocaleContext";
import { useMeasurementSystem } from "../../platform/measurementSystem";
import { useCharacter } from "../../state/CharacterContext";
import { CatalogProse } from "../CatalogProse";
import { CollapsiblePane } from "../CollapsiblePane";
import { Combobox } from "../form/Combobox";
import { WildShapeKnownFormsInput } from "../form/WildShapeKnownFormsInput";
import { ArmorModelPickList } from "./ArmorModelPickList";
import styles from "./Combat.module.css";
import { CombatReferenceOptions } from "./CombatReferenceOptions";
import { ElixirsPickList } from "./ElixirsPickList";
import { FeatCombatChoices } from "./FeatCombatChoices";
import { ManeuversPickList } from "./ManeuversPickList";
import { ReferenceTablePane } from "./ReferenceTablePane";
import { EldritchInvocationsSection } from "./WarlockCombatSections";
import { WildShapeBeastFormSection } from "./WildShapeCombatPanel";

type SpeciesFeatureCard = ReturnType<typeof buildSpeciesFeatureCards>[number];
type FeatSpecialFeatureCard = ReturnType<typeof buildFeatSpecialFeatureCards>[number];
type ClassFeatureCard = ReturnType<typeof buildClassFeatureCards>[number];
type MasteryRiderCard = ReturnType<typeof buildMasteryRiderCards>[number];
type WeaponMasteryEmptyPrompt = ReturnType<typeof buildWeaponMasteryEmptyPrompt>;
type ClassFeatureOptionPicks = NonNullable<ClassFeatureCard["optionPicks"]>;
type ClassFeatureChoice = NonNullable<ClassFeatureCard["choice"]>;

function SpeciesCantripChoice({
  featureKey,
  choice,
}: {
  featureKey: string;
  choice: NonNullable<SpeciesFeatureCard["cantripChoice"]>;
}) {
  const { dispatch } = useCharacter();
  const { t } = useLocale();
  const hintId = `species-feature-cantrip-hint-${featureKey}`;
  return (
    <Combobox
      id={`species-feature-cantrip-${featureKey}`}
      label={t("combat.speciesFeature.cantripChoice")}
      value={choice.selectedSpellKey}
      disabled={!choice.cantripSwapAvailable}
      describedBy={choice.cantripSwapAvailable ? undefined : hintId}
      onChange={(key) => dispatch({ type: "SET_SPECIES_FEATURE_CHOICE", choiceKey: choice.choiceKey, spellKey: key })}
      options={choice.options.map((option) => ({ key: option.key, label: option.name }))}
    >
      {!choice.cantripSwapAvailable ? (
        <p id={hintId} className={styles.meta}>
          {t("combat.speciesFeature.cantripSwapAfterLongRest")}
        </p>
      ) : null}
    </Combobox>
  );
}

function SpeciesFeatureCardArticle({ card }: { card: SpeciesFeatureCard }) {
  const { t, tEntity } = useLocale();
  const { formatProse } = useMeasurementSystem();
  return (
    <article className={styles.card}>
      <h4 className={styles.featureCardTitle}>
        {formatSpeciesFeatureCombatTitle(card.speciesKey, card.featureKey, card.name, t, tEntity, card.name)}
      </h4>
      {card.cantripChoice ? <SpeciesCantripChoice featureKey={card.featureKey} choice={card.cantripChoice} /> : null}
      {card.meta ? <p className={styles.meta}>{card.meta}</p> : null}
      <CatalogProse className={styles.description}>
        {formatProse(
          tEntity("catalog.species", `${card.speciesKey}.trait.${card.featureKey}`, "desc", card.description),
        )}
      </CatalogProse>
    </article>
  );
}

function FeatSpecialFeatureCardArticle({ card }: { card: FeatSpecialFeatureCard }) {
  const { t, tEntity } = useLocale();
  const { formatProse } = useMeasurementSystem();
  return (
    <article className={styles.card}>
      <h4 className={styles.featureCardTitle}>{tEntity("catalog.feats", card.featKey, "name", card.name)}</h4>
      {card.referenceOptions ? (
        <CombatReferenceOptions
          intro={card.description}
          options={card.referenceOptions}
          trailing={card.referenceTrailing}
        />
      ) : (
        <CatalogProse className={styles.description}>
          {formatProse(tEntity("catalog.feats", card.featKey, "desc", card.description))}
        </CatalogProse>
      )}
      <FeatCombatChoices featKey={card.featKey} />
      {card.meta && card.featKey === "inspiring-leader" ? (
        <p className={styles.meta}>{t("combat.inspiringLeaderTempHp", { value: card.meta })}</p>
      ) : null}
      {card.referenceTable ? (
        <ReferenceTablePane
          title={card.referenceTableTitle || t("combat.featReferenceTable")}
          options={card.referenceTable}
        />
      ) : null}
    </article>
  );
}

/** Species traits and feat features that have no combat action of their own. */
export function SpecialTraitsPane({
  speciesFeatureCards,
  featSpecialFeatureCards,
}: {
  speciesFeatureCards: SpeciesFeatureCard[];
  featSpecialFeatureCards: FeatSpecialFeatureCard[];
}) {
  const { t } = useLocale();
  const hasSpeciesCards = speciesFeatureCards.length > 0;
  const hasFeatCards = featSpecialFeatureCards.length > 0;
  return (
    <CollapsiblePane title={<span className={styles.sectionCaption}>{t("combat.racialFeatures")}</span>}>
      {hasSpeciesCards ? (
        <div className={styles.specialTraitsGroup}>
          <p className={styles.groupLabel}>{t("combat.specialTraitsSpecies")}</p>
          <div className={styles.cards}>
            {speciesFeatureCards.map((card) => (
              <SpeciesFeatureCardArticle key={card.id} card={card} />
            ))}
          </div>
        </div>
      ) : null}
      {hasFeatCards ? (
        <div
          className={
            hasSpeciesCards
              ? `${styles.specialTraitsGroup} ${styles.specialTraitsGroupSeparated}`
              : styles.specialTraitsGroup
          }
        >
          <p className={styles.groupLabel}>{t("combat.specialTraitsFeats")}</p>
          <div className={styles.cards}>
            {featSpecialFeatureCards.map((card) => (
              <FeatSpecialFeatureCardArticle key={card.id} card={card} />
            ))}
          </div>
        </div>
      ) : null}
    </CollapsiblePane>
  );
}

function ClassFeatureCardTitle({ card }: { card: ClassFeatureCard }) {
  const { t, tEntity } = useLocale();
  const name = tEntity("catalog.classes", card.catalogEntityKey, "name", card.name);
  return (
    <h4 className={styles.featureCardTitle}>
      {card.combatParentName
        ? t("combat.nestedClassFeatureTitle", { classFeatureName: card.combatParentName, abilityName: name })
        : name}
    </h4>
  );
}

function ClassFeatureOptionPickRow({
  featureKey,
  optionPicks,
  pick,
  index,
}: {
  featureKey: string;
  optionPicks: ClassFeatureOptionPicks;
  pick: string | null;
  index: number;
}) {
  const { dispatch } = useCharacter();
  const { t } = useLocale();
  const { formatProse } = useMeasurementSystem();
  const taken = optionPicks.picks.filter((entry, entryIndex) => entryIndex !== index && entry != null);
  const availableOptions = optionPicks.options.filter((option) => option.repeatable || !taken.includes(option.key));
  const selectedOption = optionPicks.options.find((option) => option.key === pick);
  const comboboxOptions =
    pick && selectedOption && !availableOptions.some((option) => option.key === pick)
      ? [...availableOptions, selectedOption]
      : availableOptions;
  return (
    <div className={styles.invocationPickGroup}>
      <Combobox
        id={`class-feature-option-pick-${featureKey}-${index}`}
        label={t("character.subclassFeatureOptionPick", { index: index + 1 })}
        value={pick}
        onChange={(optionKey) =>
          dispatch({ type: "SET_SUBCLASS_FEATURE_OPTION_PICK", choiceKey: optionPicks.choiceKey, index, optionKey })
        }
        options={comboboxOptions.map((option) => ({ key: option.key, label: option.name }))}
        placeholder={t("character.choosePlaceholder")}
      />
      {selectedOption ? (
        <CatalogProse className={styles.description}>{formatProse(selectedOption.desc)}</CatalogProse>
      ) : null}
    </div>
  );
}

function ClassFeatureOptionPickControls({ card }: { card: ClassFeatureCard }) {
  const { derived } = useCharacter();
  const optionPicks = card.optionPicks;
  if (!optionPicks) return null;
  if (card.featureKey === "combat-superiority") {
    return (
      <ManeuversPickList
        options={optionPicks.options}
        picks={optionPicks.picks}
        maxCount={optionPicks.count}
        abilityModifiers={derived.abilityModifiers}
      />
    );
  }
  if (card.featureKey === "experimental-elixir") {
    return <ElixirsPickList options={optionPicks.options} picks={optionPicks.picks} maxCount={optionPicks.count} />;
  }
  return (
    <>
      {optionPicks.picks.map((pick, index) => (
        <ClassFeatureOptionPickRow
          key={`${optionPicks.choiceKey}-${index}`}
          featureKey={card.featureKey}
          optionPicks={optionPicks}
          pick={pick}
          index={index}
        />
      ))}
    </>
  );
}

function ClassFeatureChoiceControl({ featureKey, choice }: { featureKey: string; choice: ClassFeatureChoice }) {
  const { dispatch } = useCharacter();
  const { t } = useLocale();
  if (featureKey === "armor-model") {
    return (
      <ArmorModelPickList
        choiceKey={choice.choiceKey}
        options={choice.options}
        selectedOptionKey={choice.selectedOptionKey}
      />
    );
  }
  return (
    <Combobox
      id={`class-feature-choice-${featureKey}-${choice.choiceKey}`}
      label={featureKey === "star-map" ? t("combat.starMapForm") : t("character.subclassFeatureChoice")}
      value={choice.selectedOptionKey}
      onChange={(key) => dispatch({ type: "SET_SUBCLASS_FEATURE_CHOICE", choiceKey: choice.choiceKey, optionKey: key })}
      options={choice.options.map((option) => ({ key: option.key, label: option.name }))}
      placeholder={t("character.choosePlaceholder")}
    />
  );
}

function DarkOnesBlessingButton() {
  const { character, derived, dispatch } = useCharacter();
  const { t } = useLocale();
  return (
    <button
      type="button"
      className={styles.applyTempHpButton}
      onClick={() =>
        dispatch({
          type: "APPLY_TEMPORARY_HIT_POINTS_GRANT",
          amount: darkOnesBlessingTempHp(derived.abilityModifiers.cha, character.level),
        })
      }
    >
      {t("combat.applyTempHp")}
    </button>
  );
}

/** The catalog description, or the card's own text when a choice or reference options replace it. */
function classFeatureDescription(card: ClassFeatureCard, tEntity: ReturnType<typeof useLocale>["tEntity"]): string {
  const showsSelectedChoice = card.choice?.selectedOptionKey && card.featureKey !== "armor-model";
  if (showsSelectedChoice || card.referenceOptions) return card.description;
  return tEntity("catalog.classes", card.catalogEntityKey, "desc", card.description);
}

function ClassFeatureReferenceOptions({ card }: { card: ClassFeatureCard }) {
  const { t } = useLocale();
  if (!card.referenceOptions) return null;
  return card.featureKey === "wild-magic-surge" ? (
    <ReferenceTablePane title={t("combat.wildMagicSurgeTable")} options={card.referenceOptions} />
  ) : (
    <CombatReferenceOptions options={card.referenceOptions} />
  );
}

function ClassFeatureCardArticle({ card }: { card: ClassFeatureCard }) {
  const { tEntity } = useLocale();
  const { formatProse } = useMeasurementSystem();
  const isWildShape = card.featureKey === "wild-shape";
  return (
    <article className={isWildShape ? `${styles.card} ${styles.wildShapeCard}` : styles.card}>
      <ClassFeatureCardTitle card={card} />
      <ClassFeatureOptionPickControls card={card} />
      {card.choice ? <ClassFeatureChoiceControl featureKey={card.featureKey} choice={card.choice} /> : null}
      {isWildShape ? (
        <>
          <WildShapeBeastFormSection />
          <WildShapeKnownFormsInput />
        </>
      ) : null}
      {card.meta ? <p className={styles.meta}>{card.meta}</p> : null}
      {card.featureKey === "dark-ones-blessing" ? <DarkOnesBlessingButton /> : null}
      {!isWildShape ? (
        <CatalogProse className={styles.description}>
          {formatProse(classFeatureDescription(card, tEntity))}
        </CatalogProse>
      ) : null}
      <ClassFeatureReferenceOptions card={card} />
    </article>
  );
}

/** Class feature cards, weapon mastery riders and Eldritch Invocations. */
export function ClassFeaturesPane({
  hasContent,
  classFeatureCards,
  masteryRiderCards,
  weaponMasteryEmptyPrompt,
}: {
  hasContent: boolean;
  classFeatureCards: ClassFeatureCard[];
  masteryRiderCards: MasteryRiderCard[];
  weaponMasteryEmptyPrompt: WeaponMasteryEmptyPrompt;
}) {
  const { t } = useLocale();
  const { formatProse } = useMeasurementSystem();
  const hasCards = classFeatureCards.length > 0 || masteryRiderCards.length > 0 || weaponMasteryEmptyPrompt;
  return (
    <CollapsiblePane title={<span className={styles.sectionCaption}>{t("combat.classFeatures")}</span>}>
      {!hasContent ? (
        <p className={styles.empty}>{t("combat.noClassFeatures")}</p>
      ) : (
        <>
          <EldritchInvocationsSection />
          {hasCards ? (
            <div className={styles.cards}>
              {classFeatureCards.map((card) => (
                <ClassFeatureCardArticle key={card.id} card={card} />
              ))}
              {weaponMasteryEmptyPrompt ? (
                <article className={styles.card}>
                  <h4 className={styles.featureCardTitle}>{t("combat.weaponMasteryRidersTitle")}</h4>
                  <p className={styles.description}>
                    {t("combat.classFeature.weaponMasteryEmpty", { count: weaponMasteryEmptyPrompt.count })}
                  </p>
                </article>
              ) : null}
              {masteryRiderCards.map((card) => (
                <article key={card.id} className={styles.card}>
                  <h4 className={styles.featureCardTitle}>{card.name}</h4>
                  <CatalogProse className={styles.description}>{formatProse(card.description)}</CatalogProse>
                </article>
              ))}
            </div>
          ) : null}
        </>
      )}
    </CollapsiblePane>
  );
}
