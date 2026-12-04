import { lazy, Suspense, useEffect } from "react";
import { Navigate, useParams } from "react-router";
import { CharacterPageSubtitle } from "../components/nav/CharacterPageSubtitle";
import { CharacterToolbar } from "../components/nav/CharacterToolbar";
import { CharacterViewChips } from "../components/nav/CharacterViewChips";
import { resolveCharacterViewId } from "../components/nav/characterViews";
import { characterHasCompanionTab } from "../domain/companions";
import { useLocale } from "../i18n/LocaleContext";
import { useCharacter } from "../state/CharacterContext";
import styles from "./CharacterPage.module.css";

const FormPane = lazy(() =>
  import("../components/form/FormPane").then((m) => ({ default: m.FormPane })),
);
const SheetPane = lazy(() =>
  import("../components/sheet/SheetPane").then((m) => ({ default: m.SheetPane })),
);
const EquipmentView = lazy(() =>
  import("../components/equipment/EquipmentView").then((m) => ({ default: m.EquipmentView })),
);
const SpellsView = lazy(() =>
  import("../components/spells/SpellsView").then((m) => ({ default: m.SpellsView })),
);
const CompanionsView = lazy(() =>
  import("../components/companions/CompanionsView").then((m) => ({ default: m.CompanionsView })),
);
const VitalsView = lazy(() =>
  import("../components/combat/VitalsView").then((m) => ({ default: m.VitalsView })),
);
const ActionsView = lazy(() =>
  import("../components/combat/ActionsView").then((m) => ({ default: m.ActionsView })),
);

const tabSuspenseFallback = (
  <div style={{ padding: "2rem", lineHeight: 1.5 }} role="status">
    Loading…
  </div>
);

export function CharacterPage() {
  const { view } = useParams<{ view?: string }>();
  const { t } = useLocale();
  const { character } = useCharacter();
  const viewId = resolveCharacterViewId(view);

  useEffect(() => {
    document.title = `${t("app.title")} — ${t("app.pageTitle")}`;
  }, [t]);

  if (view && viewId === null) {
    return <Navigate to="/character" replace />;
  }

  if (viewId === "companions" && !characterHasCompanionTab(character)) {
    return <Navigate to="/character" replace />;
  }

  const activeViewId = viewId ?? "form";

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>{t("app.title")}</h1>
        <p><CharacterPageSubtitle /></p>
      </header>
      <CharacterToolbar />
      <CharacterViewChips activeViewId={activeViewId} />
      <main className={styles.main}>
        <Suspense fallback={tabSuspenseFallback}>
          {activeViewId === "form" && (
            <div role="region" aria-label={t("app.tab.character")}>
              <FormPane />
            </div>
          )}
          {activeViewId === "overview" && (
            <div role="region" aria-label={t("app.tab.overview")}>
              <SheetPane />
            </div>
          )}
          {activeViewId === "equipment" && <EquipmentView />}
          {activeViewId === "spells" && <SpellsView />}
          {activeViewId === "companions" && <CompanionsView />}
          {activeViewId === "vitals" && <VitalsView />}
          {activeViewId === "actions" && <ActionsView />}
        </Suspense>
      </main>
    </div>
  );
}