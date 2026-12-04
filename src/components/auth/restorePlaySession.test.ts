import { beforeEach, describe, expect, it, vi } from "vitest";

const log: string[] = [];
const state = {
  active: null as { characterId?: string | null; campaignId?: string | null } | null,
  openCharacterFails: false,
  openCampaignFails: false,
  localCharacter: null as object | null,
  localCampaign: [] as object[],
  bindingLoaded: false,
  /** Restore steps after which the generation goes stale. */
  staleAfter: null as string | null,
};
let generation = 0;
const stale = (step: string) => {
  if (state.staleAfter === step) generation++;
};

vi.mock("../../platform/characterPersist", () => ({
  loadActivePlay: vi.fn(async () => {
    log.push("loadActivePlay");
    stale("loadActivePlay");
    return state.active;
  }),
  loadPlayerLastCharacter: vi.fn(async () => {
    log.push("loadPlayerLastCharacter");
    stale("loadPlayerLastCharacter");
    return state.localCharacter;
  }),
  loadPlayerLastCampaign: vi.fn(async () => {
    log.push("loadPlayerLastCampaign");
    stale("loadPlayerLastCampaign");
    return state.localCampaign;
  }),
}));
vi.mock("../../platform/libraryClient", () => ({
  getLibraryClient: () => ({
    openCharacter: vi.fn(async (_email: string, id: string) => {
      log.push(`openCharacter:${id}`);
      stale("openCharacter");
      if (state.openCharacterFails) throw new Error("offline");
      return { id, document: { name: "library" } };
    }),
    openCampaign: vi.fn(async (_email: string, id: string) => {
      log.push(`openCampaign:${id}`);
      stale("openCampaign");
      if (state.openCampaignFails) throw new Error("offline");
      return { id, members: [{ id: "m1", character: { name: "ally" }, initiative: undefined }] };
    }),
  }),
  beginLibraryCharacterOpen: (_email: string, id: string) => log.push(`beginOpen:${id}`),
  completeLibraryCharacterOpen: () => log.push("completeOpen"),
  setLibraryCampaignBinding: (binding: { campaignId: string }) => log.push(`bindCampaign:${binding.campaignId}`),
  getLibraryCharacterBinding: () => (state.bindingLoaded ? { loaded: true, characterId: "c-bound" } : null),
}));
vi.mock("../../platform/refreshHomebrewItemRegistry", () => ({
  refreshHomebrewItemRegistryForCharacter: vi.fn(async (_email: string, id: string) => {
    log.push(`refreshHomebrew:${id}`);
  }),
}));
vi.mock("../../platform/playSessionPersist", () => ({
  resumePlayPersist: (email: string) => log.push(`resume:${email}`),
}));

const { restorePlaySession } = await import("./restorePlaySession");

async function run(): Promise<string[]> {
  const started = generation;
  await restorePlaySession({
    email: "player@example.test",
    isCurrent: () => generation === started,
    characterDispatch: (action) => log.push(`character:${action.type}`),
    campaignDispatch: (action) =>
      log.push(`campaign:${action.type}:${action.type === "HYDRATE_MEMBERS" ? action.members.length : ""}`),
  });
  return [...log];
}

beforeEach(() => {
  log.length = 0;
  Object.assign(state, {
    active: null,
    openCharacterFails: false,
    openCampaignFails: false,
    localCharacter: null,
    localCampaign: [],
    bindingLoaded: false,
    staleAfter: null,
  });
});

describe("restorePlaySession", () => {
  it("restores local copies when nothing is active in the library", async () => {
    state.localCharacter = { name: "local" };
    state.localCampaign = [{ id: "m" }];
    expect(await run()).toEqual([
      "loadActivePlay",
      "loadPlayerLastCharacter",
      "character:LOAD_CHARACTER",
      "loadPlayerLastCampaign",
      "campaign:HYDRATE_MEMBERS:1",
      "resume:player@example.test",
    ]);
  });

  it("skips empty local copies", async () => {
    expect(await run()).toEqual([
      "loadActivePlay",
      "loadPlayerLastCharacter",
      "loadPlayerLastCampaign",
      "resume:player@example.test",
    ]);
  });

  it("opens the active library character and campaign", async () => {
    state.active = { characterId: "c1", campaignId: "k1" };
    state.bindingLoaded = true;
    expect(await run()).toEqual([
      "loadActivePlay",
      "openCharacter:c1",
      "beginOpen:c1",
      "character:LOAD_CHARACTER",
      "completeOpen",
      "refreshHomebrew:c1",
      "openCampaign:k1",
      "bindCampaign:k1",
      "campaign:HYDRATE_MEMBERS:1",
      "refreshHomebrew:c-bound",
      "resume:player@example.test",
    ]);
  });

  it("falls back to local copies when the library cannot be reached", async () => {
    state.active = { characterId: "c1", campaignId: "k1" };
    state.openCharacterFails = true;
    state.openCampaignFails = true;
    state.localCharacter = { name: "local" };
    expect(await run()).toEqual([
      "loadActivePlay",
      "openCharacter:c1",
      "loadPlayerLastCharacter",
      "character:LOAD_CHARACTER",
      "openCampaign:k1",
      "loadPlayerLastCampaign",
      "resume:player@example.test",
    ]);
  });

  it.each([
    ["loadActivePlay", ["loadActivePlay"]],
    ["openCharacter", ["loadActivePlay", "openCharacter:c1"]],
    ["openCampaign", ["loadActivePlay", "openCharacter:c1", "beginOpen:c1", "character:LOAD_CHARACTER", "completeOpen", "refreshHomebrew:c1", "openCampaign:k1"]],
  ])("stops when a newer restore starts after %s", async (step, expected) => {
    state.active = { characterId: "c1", campaignId: "k1" };
    state.staleAfter = step;
    expect(await run()).toEqual(expected);
  });

  it("stops after a local fallback when a newer restore has started", async () => {
    state.localCharacter = { name: "local" };
    state.staleAfter = "loadPlayerLastCharacter";
    expect(await run()).toEqual(["loadActivePlay", "loadPlayerLastCharacter"]);
  });
});
