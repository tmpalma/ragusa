import { useEffect, useRef, useState, useSyncExternalStore, type SubmitEvent } from "react";
import { useNavigate } from "react-router";
import { ConfirmDialog } from "../components/confirm/ConfirmDialog";
import { useLocale } from "../i18n/LocaleContext";
import {
  clearClaimedIdentity,
  isValidEmail,
  loadClaimedIdentity,
  normalizeEmail,
  saveClaimedIdentity,
  type ClaimedIdentity,
} from "../platform/claimedIdentity";
import {
  loadPlayerLastCampaign,
  loadPlayerLastCharacter,
  saveActivePlay,
  savePlayerLastCampaign,
  savePlayerLastCharacter,
} from "../platform/characterPersist";
import {
  beginLibraryCharacterOpen,
  clearLibraryCharacterBinding,
  completeLibraryCharacterOpen,
  getLibraryCampaignBinding,
  getLibraryCharacterBinding,
  getLibraryClient,
  LibraryClientError,
  setLibraryCampaignBinding,
  subscribeLibrarySession,
  type LibraryCampaignSummary,
  type LibraryCharacterSummary,
} from "../platform/libraryClient";
import { refreshHomebrewItemRegistryForCharacter } from "../platform/refreshHomebrewItemRegistry";
import { useCampaign } from "../state/CampaignContext";
import { INITIAL_CHARACTER } from "../state/characterState";
import { useCharacter } from "../state/CharacterContext";
import styles from "./AccountPage.module.css";

type PendingDelete =
  | { kind: "character"; id: string; title: string }
  | { kind: "campaign"; id: string; title: string };

function deleteConfirmKey(kind: PendingDelete["kind"]): string {
  return kind === "character" ? "account.deleteCharacterConfirm" : "account.deleteCampaignConfirm";
}

function libraryErrorMessage(
  error: unknown,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  if (error instanceof LibraryClientError) {
    if (error.code === "character_already_seated") return t("account.seatRefused");
    if (error.code === "character_has_membership") return t("account.deleteRefused");
    if (error.code === "invalid_character_file") return t("account.importFailed");
    if (error.code === "empty_title") return t("account.titleRequired");
  }
  return t("account.libraryError");
}

interface PlayerLibrary {
  email: string;
  characters: LibraryCharacterSummary[];
  campaigns: LibraryCampaignSummary[];
}

async function fetchPlayerLibrary(email: string): Promise<PlayerLibrary> {
  const client = getLibraryClient();
  const [characters, campaigns] = await Promise.all([client.listCharacters(email), client.listCampaigns(email)]);
  return { email, characters, campaigns };
}

/** The library rows for the claimed identity; a listing loaded for another email is ignored. */
function visibleLibrary(
  library: PlayerLibrary | null,
  identity: ClaimedIdentity | null,
  campaignBinding: ReturnType<typeof getLibraryCampaignBinding>,
) {
  const matchingLibrary = library && identity && library.email === identity.email ? library : null;
  return {
    characters: matchingLibrary?.characters ?? [],
    campaigns: matchingLibrary?.campaigns ?? [],
    libraryReady: matchingLibrary != null,
    activeCampaignId: identity && campaignBinding?.email === identity.email ? campaignBinding.campaignId : null,
  };
}

/** The claimed player's library listing, loaded when the identity changes. */
function usePlayerLibrary(identity: ClaimedIdentity | null, setError: (message: string | null) => void) {
  const { t } = useLocale();
  const [library, setLibrary] = useState<PlayerLibrary | null>(null);

  useEffect(() => {
    if (!identity) return;
    let cancelled = false;

    void (async () => {
      try {
        await getLibraryClient().ensurePlayer(identity.email);
        const next = await fetchPlayerLibrary(identity.email);
        if (!cancelled) setLibrary(next);
      } catch (caught) {
        if (!cancelled) setError(libraryErrorMessage(caught, t));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [identity, t, setError]);

  async function reload(nextIdentity: ClaimedIdentity): Promise<void> {
    setLibrary(await fetchPlayerLibrary(nextIdentity.email));
  }

  return { library, setLibrary, reload };
}

function ClaimedIdentityPanel({
  identity,
  pending,
  onChange,
  onForget,
}: {
  identity: ClaimedIdentity;
  pending: boolean;
  onChange: () => void;
  onForget: () => void;
}) {
  const { t } = useLocale();
  return (
    <>
      <p className={styles.note}>
        {t("account.claimedAs", { email: identity.email })}
      </p>
      <div className={styles.actions}>
        <button type="button" className={styles.buttonSecondary} onClick={onChange} disabled={pending}>
          {t("account.changeIdentity")}
        </button>
        <button type="button" className={styles.buttonSecondary} onClick={onForget} disabled={pending}>
          {t("account.forget")}
        </button>
      </div>
      <p className={styles.hint}>{t("account.forgetHint")}</p>
    </>
  );
}

function IdentityForm({
  email,
  identity,
  pending,
  onEmailChange,
  onSubmit,
  onCancel,
}: {
  email: string;
  identity: ClaimedIdentity | null;
  pending: boolean;
  onEmailChange: (email: string) => void;
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
  onCancel: (identity: ClaimedIdentity) => void;
}) {
  const { t } = useLocale();
  return (
    <form className={styles.form} onSubmit={onSubmit}>
      <div className={styles.fields}>
        <div className={styles.field}>
          <label htmlFor="account-email">{t("account.email")}</label>
          <input
            id="account-email"
            type="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(event) => onEmailChange(event.target.value)}
          />
        </div>
      </div>
      <div className={styles.actions}>
        <button type="submit" className={styles.button} disabled={pending}>
          {t("account.continue")}
        </button>
        {identity ? (
          <button
            type="button"
            className={styles.buttonSecondary}
            disabled={pending}
            onClick={() => onCancel(identity)}
          >
            {t("account.cancel")}
          </button>
        ) : null}
      </div>
    </form>
  );
}

function CharacterRow({
  row,
  campaigns,
  pending,
  seatChoice,
  onSeatChoice,
  onOpen,
  onSeat,
  onUnseat,
  onDelete,
}: {
  row: LibraryCharacterSummary;
  campaigns: LibraryCampaignSummary[];
  pending: boolean;
  seatChoice: string;
  onSeatChoice: (campaignId: string) => void;
  onOpen: () => void;
  onSeat: (event: SubmitEvent<HTMLFormElement>) => void;
  onUnseat: (characterId: string, campaignId: string) => void;
  onDelete: () => void;
}) {
  const { t } = useLocale();
  return (
    <li className={styles.item}>
      <div>
        <span className={styles.itemTitle}>{row.title}</span>
        <span className={styles.meta}>
          {row.campaignTitle ? t("account.inCampaign", { campaign: row.campaignTitle }) : t("account.notSeated")}
        </span>
      </div>
      <div className={styles.itemActions}>
        <button type="button" className={styles.button} disabled={pending} onClick={onOpen}>
          {t("account.open")}
        </button>
        {row.campaignId ? (
          <button
            type="button"
            className={styles.buttonSecondary}
            disabled={pending}
            onClick={() => {
              if (row.campaignId) onUnseat(row.id, row.campaignId);
            }}
          >
            {t("account.unseat")}
          </button>
        ) : (
          <form className={styles.inlineForm} onSubmit={onSeat}>
            <select
              aria-label={t("account.chooseCampaign")}
              value={seatChoice}
              disabled={pending || campaigns.length === 0}
              onChange={(event) => onSeatChoice(event.target.value)}
            >
              <option value="">{t("account.chooseCampaign")}</option>
              {campaigns.map((campaign) => (
                <option key={campaign.id} value={campaign.id}>
                  {campaign.title}
                </option>
              ))}
            </select>
            <button type="submit" className={styles.buttonSecondary} disabled={pending || campaigns.length === 0}>
              {t("account.seat")}
            </button>
          </form>
        )}
        <button type="button" className={styles.buttonSecondary} disabled={pending} onClick={onDelete}>
          {t("account.delete")}
        </button>
      </div>
    </li>
  );
}

function CampaignRow({
  row,
  active,
  pending,
  onOpen,
  onDelete,
}: {
  row: LibraryCampaignSummary;
  active: boolean;
  pending: boolean;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const { t } = useLocale();
  return (
    <li className={active ? `${styles.item} ${styles.itemActive}` : styles.item}>
      <div>
        <span className={styles.itemTitle}>{row.title}</span>
        <span className={styles.meta}>{t("account.memberCount", { count: row.memberCount })}</span>
      </div>
      <div className={styles.itemActions}>
        <button type="button" className={styles.button} disabled={pending} onClick={onOpen}>
          {t("account.open")}
        </button>
        <button type="button" className={styles.buttonSecondary} disabled={pending} onClick={onDelete}>
          {t("account.delete")}
        </button>
      </div>
    </li>
  );
}

export function AccountPage() {
  const { t } = useLocale();
  const navigate = useNavigate();
  const { character, dispatch: characterDispatch } = useCharacter();
  const { members, dispatch: campaignDispatch } = useCampaign();
  const [identity, setIdentity] = useState<ClaimedIdentity | null>(() => loadClaimedIdentity());
  const [editing, setEditing] = useState(() => loadClaimedIdentity() == null);
  const [email, setEmail] = useState(() => loadClaimedIdentity()?.email ?? "");
  const [characterName, setCharacterName] = useState("");
  const [campaignName, setCampaignName] = useState("");
  const [seatChoice, setSeatChoice] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const { library, setLibrary, reload } = usePlayerLibrary(identity, setError);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const campaignBinding = useSyncExternalStore(
    subscribeLibrarySession,
    getLibraryCampaignBinding,
    getLibraryCampaignBinding,
  );
  const { characters, campaigns, libraryReady, activeCampaignId } = visibleLibrary(library, identity, campaignBinding);

  useEffect(() => {
    document.title = `${t("account.pageTitle")} — ${t("app.pageTitle")}`;
  }, [t]);

  async function run(action: () => Promise<void>): Promise<void> {
    setError(null);
    setPending(true);
    try {
      await action();
    } catch (caught) {
      setError(libraryErrorMessage(caught, t));
    } finally {
      setPending(false);
    }
  }

  async function restoreLocalPlay(forEmail: string): Promise<void> {
    const [storedCharacter, storedMembers] = await Promise.all([
      loadPlayerLastCharacter(forEmail),
      loadPlayerLastCampaign(forEmail),
    ]);
    clearLibraryCharacterBinding();
    setLibraryCampaignBinding(null);
    characterDispatch({
      type: "LOAD_CHARACTER",
      character: storedCharacter ?? INITIAL_CHARACTER,
    });
    campaignDispatch({ type: "HYDRATE_MEMBERS", members: storedMembers });
  }

  function submitIdentity(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextEmail = normalizeEmail(email);
    if (!isValidEmail(nextEmail)) {
      setError(t("account.emailInvalid"));
      return;
    }
    const nextIdentity = { email: nextEmail };
    void run(async () => {
      const previous = identity;
      saveClaimedIdentity(nextIdentity);
      await getLibraryClient().ensurePlayer(nextIdentity.email);
      if (previous && previous.email !== nextIdentity.email) {
        await restoreLocalPlay(nextIdentity.email);
      }
      setIdentity(nextIdentity);
      setEditing(false);
    });
  }

  function forgetIdentity() {
    void run(async () => {
      const previousEmail = identity?.email;
      clearClaimedIdentity();
      if (previousEmail) {
        await restoreLocalPlay(previousEmail);
      } else {
        clearLibraryCharacterBinding();
        setLibraryCampaignBinding(null);
        characterDispatch({ type: "LOAD_CHARACTER", character: INITIAL_CHARACTER });
        campaignDispatch({ type: "HYDRATE_MEMBERS", members: [] });
      }
      setIdentity(null);
      setEditing(true);
      setEmail("");
      setLibrary(null);
    });
  }

  function createCharacter(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!identity) return;
    const title = characterName.trim();
    if (!title) {
      setError(t("account.titleRequired"));
      return;
    }
    void run(async () => {
      await getLibraryClient().createCharacter(identity.email, {
        title,
        document: { ...INITIAL_CHARACTER, name: title },
      });
      setCharacterName("");
      await reload(identity);
    });
  }

  async function bindActiveCampaign(campaignId: string): Promise<void> {
    if (!identity) return;
    if (!getLibraryCampaignBinding()) {
      await savePlayerLastCampaign(identity.email, members);
    }
    const record = await getLibraryClient().openCampaign(identity.email, campaignId);
    setLibraryCampaignBinding({ email: identity.email, campaignId: record.id });
    campaignDispatch({
      type: "HYDRATE_MEMBERS",
      members: record.members.map((member) => ({
        id: member.id,
        character: member.character,
        initiative: member.initiative,
      })),
    });
    await saveActivePlay(identity.email, { campaignId: record.id });
  }

  function createCampaign(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!identity) return;
    const title = campaignName.trim();
    if (!title) {
      setError(t("account.titleRequired"));
      return;
    }
    void run(async () => {
      const record = await getLibraryClient().createCampaign(identity.email, { title });
      setCampaignName("");
      await reload(identity);
      await bindActiveCampaign(record.id);
    });
  }

  async function openCharacter(characterId: string) {
    if (!identity) return;
    await run(async () => {
      if (!getLibraryCharacterBinding()) {
        await savePlayerLastCharacter(identity.email, character);
      }
      const record = await getLibraryClient().openCharacter(identity.email, characterId);
      beginLibraryCharacterOpen(identity.email, record.id);
      characterDispatch({ type: "LOAD_CHARACTER", character: record.document });
      completeLibraryCharacterOpen();
      await refreshHomebrewItemRegistryForCharacter(identity.email, record.id);
      await saveActivePlay(identity.email, { characterId: record.id });
      void navigate("/character");
    });
  }

  async function openCampaign(campaignId: string) {
    if (!identity) return;
    await run(async () => {
      await bindActiveCampaign(campaignId);
      void navigate("/campaign");
    });
  }

  function seat(event: SubmitEvent<HTMLFormElement>, characterId: string) {
    event.preventDefault();
    if (!identity) return;
    const campaignId = seatChoice[characterId] ?? "";
    if (!campaignId) {
      setError(t("account.chooseCampaignRequired"));
      return;
    }
    void run(async () => {
      await getLibraryClient().seatCharacter(identity.email, campaignId, characterId);
      await reload(identity);
    });
  }

  function unseat(characterId: string, campaignId: string) {
    if (!identity) return;
    void run(async () => {
      await getLibraryClient().unseatCharacter(identity.email, campaignId, characterId);
      await reload(identity);
    });
  }

  function confirmDelete() {
    if (!identity || !pendingDelete) return;
    const target = pendingDelete;
    setPendingDelete(null);
    void run(async () => {
      const client = getLibraryClient();
      if (target.kind === "character") {
        await client.deleteCharacter(identity.email, target.id);
      } else {
        await client.deleteCampaign(identity.email, target.id);
        if (getLibraryCampaignBinding()?.campaignId === target.id) {
          setLibraryCampaignBinding(null);
          campaignDispatch({ type: "HYDRATE_MEMBERS", members: [] });
        }
      }
      await reload(identity);
    });
  }

  function importFile(file: File) {
    if (!identity) return;
    void run(async () => {
      const source = await file.text();
      await getLibraryClient().importCharacter(identity.email, source);
      await reload(identity);
    });
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>{t("account.title")}</h1>
        <p>{t("account.subtitle")}</p>
        <p className={styles.note}>{identity ? t("account.claimedLocalNote") : t("account.localPlayNote")}</p>
      </header>

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      <section className={styles.section} aria-labelledby="account-identity-heading">
        <h2 id="account-identity-heading">{t("account.identityTitle")}</h2>
        {identity && !editing ? (
          <ClaimedIdentityPanel
            identity={identity}
            pending={pending}
            onChange={() => setEditing(true)}
            onForget={forgetIdentity}
          />
        ) : (
          <IdentityForm
            email={email}
            identity={identity}
            pending={pending}
            onEmailChange={setEmail}
            onSubmit={submitIdentity}
            onCancel={(current) => {
              setEmail(current.email);
              setEditing(false);
              setError(null);
            }}
          />
        )}
      </section>

      {identity ? (
        <>
          <section className={styles.section} aria-labelledby="account-characters-heading">
            <h2 id="account-characters-heading">{t("account.charactersTitle")}</h2>
            <form className={styles.inlineForm} onSubmit={createCharacter}>
              <input
                aria-label={t("account.characterName")}
                type="text"
                value={characterName}
                placeholder={t("account.characterName")}
                onChange={(event) => setCharacterName(event.target.value)}
              />
              <button type="submit" className={styles.button} disabled={pending}>
                {t("account.createCharacter")}
              </button>
              <button
                type="button"
                className={styles.buttonSecondary}
                disabled={pending}
                onClick={() => fileInputRef.current?.click()}
              >
                {t("account.importCharacter")}
              </button>
              <input
                ref={fileInputRef}
                className={styles.fileInput}
                type="file"
                accept="application/json,.json"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) importFile(file);
                }}
              />
            </form>
            {libraryReady && characters.length === 0 ? <p className={styles.empty}>{t("account.emptyCharacters")}</p> : null}
            <ul className={styles.list}>
              {characters.map((row) => (
                <CharacterRow
                  key={row.id}
                  row={row}
                  campaigns={campaigns}
                  pending={pending}
                  seatChoice={seatChoice[row.id] ?? ""}
                  onSeatChoice={(campaignId) => setSeatChoice((current) => ({ ...current, [row.id]: campaignId }))}
                  onOpen={() => void openCharacter(row.id)}
                  onSeat={(event) => seat(event, row.id)}
                  onUnseat={unseat}
                  onDelete={() => setPendingDelete({ kind: "character", id: row.id, title: row.title })}
                />
              ))}
            </ul>
          </section>

          <section className={styles.section} aria-labelledby="account-campaigns-heading">
            <h2 id="account-campaigns-heading">{t("account.campaignsTitle")}</h2>
            <form className={styles.inlineForm} onSubmit={createCampaign}>
              <input
                aria-label={t("account.campaignName")}
                type="text"
                value={campaignName}
                placeholder={t("account.campaignName")}
                onChange={(event) => setCampaignName(event.target.value)}
              />
              <button type="submit" className={styles.button} disabled={pending}>
                {t("account.createCampaign")}
              </button>
            </form>
            {libraryReady && campaigns.length === 0 ? <p className={styles.empty}>{t("account.emptyCampaigns")}</p> : null}
            <ul className={styles.list}>
              {campaigns.map((row) => (
                <CampaignRow
                  key={row.id}
                  row={row}
                  active={activeCampaignId === row.id}
                  pending={pending}
                  onOpen={() => void openCampaign(row.id)}
                  onDelete={() => setPendingDelete({ kind: "campaign", id: row.id, title: row.title })}
                />
              ))}
            </ul>
          </section>
        </>
      ) : null}

      <ConfirmDialog
        open={pendingDelete != null}
        message={
          pendingDelete ? t(deleteConfirmKey(pendingDelete.kind), { name: pendingDelete.title }) : ""
        }
        confirmLabel={t("account.delete")}
        onCancel={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
