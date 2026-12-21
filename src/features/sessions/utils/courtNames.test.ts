import { describe, expect, it } from "vitest";
import { parseSessionMetadata, setSessionCourtNames } from "@/lib/utils";
import { readCourtNames } from "./courtNames";

function form(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

describe("readCourtNames", () => {
  it("reads typed names and fills blanks with Court N", () => {
    expect(readCourtNames(form({ courtName_1: " Center ", courtName_2: "  ", courtName_3: "Court C" }), 3)).toEqual({
      "1": "Center",
      "2": "Court 2",
      "3": "Court C",
    });
  });

  it("ignores names past the court count", () => {
    expect(readCourtNames(form({ courtName_1: "A", courtName_2: "B", courtName_3: "C" }), 2)).toEqual({
      "1": "A",
      "2": "B",
    });
  });

  it("returns null when the form has no court name inputs", () => {
    expect(readCourtNames(form({ courtCount: "3" }), 3)).toBeNull();
  });

  it("strips HTML and caps the length", () => {
    const names = readCourtNames(form({ courtName_1: "<b>Main</b>", courtName_2: "x".repeat(80) }), 2);
    expect(names?.["1"]).toBe("Main");
    expect(names?.["2"]).toHaveLength(50);
  });

  it("survives being saved on the session", () => {
    const names = readCourtNames(form({ courtName_1: "Hall [A]", courtName_2: "" }), 2)!;
    const meta = parseSessionMetadata(setSessionCourtNames("Fun night [courts:2]", names));
    expect(meta.courtNames).toEqual({ "1": "Hall [A]", "2": "Court 2" });
    expect(meta.cleanDescription).toBe("Fun night");
  });
});
