import { useLayoutEffect, useRef, type ReactNode } from "react";
import { clearLibraryCharacterBinding, setLibraryCampaignBinding } from "../../platform/libraryClient";
import { clearHomebrewItemRegistryForSession } from "../../platform/refreshHomebrewItemRegistry";
import { suspendPlayPersist } from "../../platform/playSessionPersist";
import { INITIAL_CHARACTER } from "../../state/characterState";
import { useCampaign } from "../../state/CampaignContext";
import { useCharacter } from "../../state/CharacterContext";
import { useSession } from "../../state/SessionContext";
import { restorePlaySession } from "./restorePlaySession";

export function PlaySessionGate({ children }: { children: ReactNode }) {
  const { status, session } = useSession();
  const { dispatch: characterDispatch } = useCharacter();
  const { dispatch: campaignDispatch } = useCampaign();
  const restoreGenerationRef = useRef(0);

  useLayoutEffect(() => {
    if (status === "loading") return;

    const email = session?.email ?? null;
    suspendPlayPersist();
    clearLibraryCharacterBinding();
    setLibraryCampaignBinding(null);
    clearHomebrewItemRegistryForSession();
    characterDispatch({ type: "LOAD_CHARACTER", character: INITIAL_CHARACTER });
    campaignDispatch({ type: "HYDRATE_MEMBERS", members: [] });

    if (!email) return;

    const generation = ++restoreGenerationRef.current;
    void restorePlaySession({
      email,
      isCurrent: () => generation === restoreGenerationRef.current,
      characterDispatch,
      campaignDispatch,
    });
  }, [status, session?.email, characterDispatch, campaignDispatch]);

  return children;
}
