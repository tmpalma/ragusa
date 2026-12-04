import { describe, expect, it } from "vitest";
import { inferAppliesTo } from "./extract-srd-items.js";

const weapons = new Set(["longsword", "shortbow"]);
const armor = new Set(["chain-mail", "shield"]);

describe("inferAppliesTo", () => {
  it("treats ammunition-only type requirements as ammunition", () => {
    expect(inferAppliesTo([{ type: "A|XPHB" }, { type: "AF" }], [], weapons, armor)).toBe("ammunition");
    expect(inferAppliesTo([{ type: "A", name: "Arrow" }], [{ type: "A" }], weapons, armor)).toBe("weapon");
  });

  it("scores weapon and armor evidence, preferring weapons on ties", () => {
    expect(inferAppliesTo(undefined, [{ type: ["LA", "MA"] }], weapons, armor)).toBe("armor");
    expect(inferAppliesTo(undefined, [{ name: "Chain Mail" }, { weapon: true }], weapons, armor)).toBe("weapon");
    expect(inferAppliesTo(undefined, [{ name: "Chain Mail" }, { name: "Shield", type: "S" }, { sword: true }], weapons, armor)).toBe(
      "armor",
    );
    expect(inferAppliesTo(undefined, [], weapons, armor)).toBe("weapon");
  });
});
