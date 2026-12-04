import { describe, expect, it } from "vitest";
import { carriedWeightLb } from "./carryingCapacity";
import {
  applyAmmunitionStored,
  applyItemStoredIn,
  canStoreInContainer,
  containerFillSummary,
  containerSpec,
} from "./itemContainers";
import { INITIAL_CHARACTER, characterReducer } from "../state/characterState";

describe("itemContainers", () => {
  it("reads container specs from fixtures", () => {
    expect(containerSpec("backpack")?.weightCapacityLb).toBe(30);
    expect(containerSpec("bag-of-holding")?.contentsWeightless).toBe(true);
  });

  it("pools doubled backpack capacity", () => {
    let state = characterReducer(INITIAL_CHARACTER, { type: "ADD_ADVENTURING_GEAR", itemKey: "backpack" });
    state = characterReducer(state, { type: "SET_ADVENTURING_GEAR_QUANTITY", itemKey: "backpack", value: 2 });
    state = characterReducer(state, { type: "ADD_ADVENTURING_GEAR", itemKey: "rope" });
    state = characterReducer(state, {
      type: "SET_ITEM_STORED_IN",
      itemRef: "gear:rope",
      containerKey: "backpack",
    });
    const fill = containerFillSummary(state, "backpack");
    expect(fill?.weightCapacityLb).toBe(60);
    expect(fill?.weightUsedLb).toBeGreaterThan(0);
    expect(carriedWeightLb(state)).toBeGreaterThan(0);
  });

  it("drops carried weight for bag of holding contents", () => {
    let state = characterReducer(INITIAL_CHARACTER, { type: "ADD_ADVENTURING_GEAR", itemKey: "bag-of-holding" });
    state = characterReducer(state, { type: "ADD_ADVENTURING_GEAR", itemKey: "rope" });
    const before = carriedWeightLb(state);
    state = characterReducer(state, {
      type: "SET_ITEM_STORED_IN",
      itemRef: "gear:rope",
      containerKey: "bag-of-holding",
    });
    const after = carriedWeightLb(state);
    expect(after).toBeLessThan(before);
  });

  it("rejects nesting containers", () => {
    let state = characterReducer(INITIAL_CHARACTER, { type: "ADD_ADVENTURING_GEAR", itemKey: "backpack" });
    state = characterReducer(state, { type: "ADD_ADVENTURING_GEAR", itemKey: "bag-of-holding" });
    expect(canStoreInContainer(state, "gear:backpack", "bag-of-holding")).toBe(false);
    const applied = applyItemStoredIn(state, "gear:backpack", "bag-of-holding");
    expect(applied).toBeNull();
  });

  it("enforces quiver arrow cap", () => {
    let state = characterReducer(INITIAL_CHARACTER, { type: "ADD_ADVENTURING_GEAR", itemKey: "quiver" });
    state = characterReducer(state, { type: "SET_AMMUNITION_REMAINING", ammoType: "arrows", value: 40 });
    expect(applyAmmunitionStored(state, "arrows", "quiver", 21)).toBeNull();
    const stored = applyAmmunitionStored(state, "arrows", "quiver", 20);
    expect(stored?.ammunitionStored).toEqual([{ ammoType: "arrows", containerKey: "quiver", count: 20 }]);
  });

  it("clears stored items when container removed", () => {
    let state = characterReducer(INITIAL_CHARACTER, { type: "ADD_ADVENTURING_GEAR", itemKey: "backpack" });
    state = characterReducer(state, { type: "ADD_ADVENTURING_GEAR", itemKey: "rope" });
    state = characterReducer(state, {
      type: "SET_ITEM_STORED_IN",
      itemRef: "gear:rope",
      containerKey: "backpack",
    });
    state = characterReducer(state, { type: "REMOVE_ADVENTURING_GEAR", itemKey: "backpack" });
    expect(state.adventuringGear.find((entry) => entry.key === "rope")?.storedIn).toBeUndefined();
  });
});