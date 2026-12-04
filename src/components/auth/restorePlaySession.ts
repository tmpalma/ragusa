import type { Dispatch } from "react";
import { loadActivePlay, loadPlayerLastCampaign, loadPlayerLastCharacter } from "../../platform/characterPersist";
import {
  beginLibraryCharacterOpen,
  completeLibraryCharacterOpen,
  getLibraryCharacterBinding,
  getLibraryClient,
  setLibraryCampaignBinding,
} from "../../platform/libraryClient";
import { resumePlayPersist } from "../../platform/playSessionPersist";
import { refreshHomebrewItemRegistryForCharacter } from "../../platform/refreshHomebrewItemRegistry";
import type { CampaignAction } from "../../state/campaignState";
import type { CharacterAction } from "../../state/characterState";

/** False once a newer restore has started; every step stops as soon as it is. */
type IsCurrent = () => boolean;

interface RestoreTargets {
  email: string;
  isCurrent: IsCurrent;
  characterDispatch: Dispatch<CharacterAction>;
  campaignDispatch: Dispatch<CampaignAction>;
}

async function restoreLocalCharacter({ email, isCurrent, characterDispatch }: RestoreTargets): Promise<boolean> {
  const local = await loadPlayerLastCharacter(email);
  if (!isCurrent()) return false;
  if (local != null) characterDispatch({ type: "LOAD_CHARACTER", character: local });
  return true;
}

/** Opens the active library character, falling back to the last local character. */
async function restoreCharacter(targets: RestoreTargets, characterId: string | null | undefined): Promise<boolean> {
  if (!characterId) return restoreLocalCharacter(targets);
  const { email, isCurrent, characterDispatch } = targets;
  try {
    const record = await getLibraryClient().openCharacter(email, characterId);
    if (!isCurrent()) return false;
    beginLibraryCharacterOpen(email, record.id);
    characterDispatch({ type: "LOAD_CHARACTER", character: record.document });
    completeLibraryCharacterOpen();
    await refreshHomebrewItemRegistryForCharacter(email, record.id);
    return true;
  } catch {
    return restoreLocalCharacter(targets);
  }
}

async function restoreLocalCampaign({ email, isCurrent, campaignDispatch }: RestoreTargets): Promise<boolean> {
  const members = await loadPlayerLastCampaign(email);
  if (!isCurrent()) return false;
  if (members.length > 0) campaignDispatch({ type: "HYDRATE_MEMBERS", members });
  return true;
}

/** Opens the active library campaign, falling back to the last local party. */
async function restoreCampaign(targets: RestoreTargets, campaignId: string | null | undefined): Promise<boolean> {
  if (!campaignId) return restoreLocalCampaign(targets);
  const { email, isCurrent, campaignDispatch } = targets;
  try {
    const record = await getLibraryClient().openCampaign(email, campaignId);
    if (!isCurrent()) return false;
    setLibraryCampaignBinding({ email, campaignId: record.id });
    campaignDispatch({
      type: "HYDRATE_MEMBERS",
      members: record.members.map((member) => ({
        id: member.id,
        character: member.character,
        initiative: member.initiative ?? null,
      })),
    });
    return true;
  } catch {
    return restoreLocalCampaign(targets);
  }
}

/**
 * Restores the signed-in player's active character and campaign (library first, then local copies),
 * refreshes homebrew for a library character, and resumes persistence.
 */
export async function restorePlaySession(targets: RestoreTargets): Promise<void> {
  const { email, isCurrent } = targets;
  const active = await loadActivePlay(email);
  if (!isCurrent()) return;
  if (!(await restoreCharacter(targets, active?.characterId))) return;
  if (!(await restoreCampaign(targets, active?.campaignId))) return;
  if (!isCurrent()) return;
  const binding = getLibraryCharacterBinding();
  if (binding?.loaded) {
    await refreshHomebrewItemRegistryForCharacter(email, binding.characterId);
  }
  resumePlayPersist(email);
}
