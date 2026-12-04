import { describe, expect, it } from "vitest";
import { buildCatalogMarkdown } from "./writeLocaleCatalog.js";

describe("buildCatalogMarkdown", () => {
  const files = buildCatalogMarkdown([{ key: "light", name: "Light", desc: "Glow." }] as never, {
    magicItems: [],
    backgrounds: [{ key: "sage", name: "Sage", startingEquipment: [{ label: "Option A", items: ["Quill (ink)"] }] }] as never,
    classes: [
      { key: "testclass", name: "Test", features: [{ key: "f", name: "F", desc: "Fd" }], startingEquipment: [] },
    ] as never,
  });

  it("writes one file per catalog, in a fixed order", () => {
    expect(Object.keys(files)).toEqual([
      "species.md",
      "classes.md",
      "backgrounds.md",
      "feats.md",
      "conditions.md",
      "beasts.md",
      "spells.md",
      "magicItems.md",
      "adventuringGear.md",
      "genericVariants.md",
      "weapons.md",
      "armor.md",
      "alignments.md",
      "deities.md",
      "languages.md",
      "glossary.md",
    ]);
  });

  it("writes name and description sections", () => {
    expect(files["spells.md"]).toBe("## light.name\nLight\n\n## light.desc\nGlow.\n");
    expect(files["magicItems.md"]).toBe("\n");
  });

  it("keys starting equipment by option and item slug", () => {
    expect(files["backgrounds.md"]).toBe("## sage.name\nSage\n\n## sage.equipment.option-a.quill-ink\nQuill (ink)\n");
    expect(files["classes.md"]).toMatch(
      /^## testclass\.name\nTest\n\n## testclass\.feature\.f\.name\nF\n\n## testclass\.feature\.f\.desc\nFd\n\n## \w+\.subclass\./,
    );
  });

  it("capitalizes speed types in the glossary", () => {
    expect(files["glossary.md"]).toContain("## speedType.walk\nWalk\n");
  });
});
