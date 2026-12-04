import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { RequireSession } from "./components/auth/RequireSession";
import { PlaySessionGate } from "./components/auth/PlaySessionGate";
import { SkillConflictToast } from "./components/form/SkillConflictToast";
import { CachedCatalogBootToast } from "./components/toast/CachedCatalogBootToast";
import { AppShell } from "./components/nav/AppShell";
import { setupLibraryClient } from "./platform/configureLibraryClient";
import { CampaignProvider } from "./state/CampaignContext";
import { CharacterProvider } from "./state/CharacterContext";
import { SessionProvider } from "./state/SessionContext";
import { TableRulesProvider } from "./state/TableRulesContext";

const LoginPage = lazy(() =>
  import("./pages/LoginPage").then((m) => ({ default: m.LoginPage })),
);
const WelcomePage = lazy(() =>
  import("./pages/WelcomePage").then((m) => ({ default: m.WelcomePage })),
);
const CharacterPage = lazy(() =>
  import("./pages/CharacterPage").then((m) => ({ default: m.CharacterPage })),
);
const CampaignPage = lazy(() =>
  import("./pages/CampaignPage").then((m) => ({ default: m.CampaignPage })),
);
const AccountPage = lazy(() =>
  import("./pages/AccountPage").then((m) => ({ default: m.AccountPage })),
);

setupLibraryClient();

function App() {
  return (
    <BrowserRouter>
      <SessionProvider>
        <TableRulesProvider>
          <CharacterProvider>
            <CampaignProvider>
              <PlaySessionGate>
              <SkillConflictToast />
              <CachedCatalogBootToast />
              <Suspense
                fallback={
                  <div style={{ padding: "2rem", lineHeight: 1.5 }} role="status">
                    Loading…
                  </div>
                }
              >
                <Routes>
                  <Route path="login" element={<LoginPage />} />
                  <Route element={<RequireSession />}>
                    <Route element={<AppShell />}>
                      <Route index element={<WelcomePage />} />
                      <Route path="character">
                        <Route index element={<CharacterPage />} />
                        <Route path=":view" element={<CharacterPage />} />
                      </Route>
                      <Route path="campaign">
                        <Route index element={<Navigate to="party" replace />} />
                        <Route path=":view" element={<CampaignPage />} />
                      </Route>
                      <Route path="account" element={<AccountPage />} />
                      <Route path="*" element={<Navigate to="/" replace />} />
                    </Route>
                  </Route>
                </Routes>
              </Suspense>
              </PlaySessionGate>
            </CampaignProvider>
          </CharacterProvider>
        </TableRulesProvider>
      </SessionProvider>
    </BrowserRouter>
  );
}

export default App;