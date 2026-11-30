import { describe, expect, it } from "vitest";
import { skillBonus } from "./skills";

describe("skillBonus", () => {
  it("returns just the ability modifier when not proficient", () => {
    expect(skillBonus(3, "none", false, 2)).toBe(3);
  });

  it("adds the proficiency bonus once when proficient", () => {
    expect(skillBonus(3, "proficient", false, 2)).toBe(5);
  });

  it("adds the proficiency bonus twice when expert", () => {
    expect(skillBonus(3, "expert", false, 2)).toBe(7);
  });

  it("handles negative ability modifiers", () => {
    expect(skillBonus(-1, "proficient", false, 2)).toBe(1);
  });
});
