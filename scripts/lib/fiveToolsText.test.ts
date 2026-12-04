import { describe, expect, it } from "vitest";
import { flattenFiveToolsEntries } from "./fiveToolsText.js";

describe("flattenFiveToolsEntries", () => {
  it("renders strings, numbers and empty values", () => {
    expect(flattenFiveToolsEntries(null)).toBe("");
    expect(flattenFiveToolsEntries(true)).toBe("");
    expect(flattenFiveToolsEntries(7)).toBe("7");
    expect(flattenFiveToolsEntries("  Make a {@dc 15} save with {@spell fire bolt|phb|Fire Bolt}. ")).toBe(
      "Make a DC 15 save with Fire Bolt.",
    );
  });

  it("joins arrays as paragraphs and indents list items", () => {
    expect(flattenFiveToolsEntries(["one", "", "two"])).toBe("one\n\ntwo");
    expect(flattenFiveToolsEntries({ type: "list", items: ["a", ["b", "c"], null] })).toBe("- a\n- b\n  c");
  });

  it("renders tables as caption, labels and rows", () => {
    expect(
      flattenFiveToolsEntries({
        type: "table",
        caption: "Cap {@dc 10}",
        colLabels: ["d6", "Effect"],
        rows: [["1", "Fire"], "solo", []],
      }),
    ).toBe("Cap DC 10\nd6 | Effect\n1 | Fire\nsolo");
  });

  it("prefixes named entries, falling back to the name or body alone", () => {
    expect(flattenFiveToolsEntries({ type: "entries", name: "Rage", entries: ["Hit harder."] })).toBe(
      "**Rage.** Hit harder.",
    );
    expect(flattenFiveToolsEntries({ type: "inset", entry: "Body only" })).toBe("Body only");
    expect(flattenFiveToolsEntries({ name: "Name only" })).toBe("Name only");
    expect(flattenFiveToolsEntries({ type: "list", items: "not a list", name: "Odd" })).toBe("**Odd.** not a list");
  });
});
