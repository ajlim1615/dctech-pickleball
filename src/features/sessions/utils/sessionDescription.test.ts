import { describe, it, expect } from "vitest";
import { parseSessionDescription } from "@/features/sessions/utils/sessionDescription";

describe("parseSessionDescription", () => {
  it("extracts trailing Sponsored by clause into sponsor while keeping main body clean", () => {
    const raw =
      "Please wear either GRAY or PINK tomorrow. 🩶🩷 Any comfortable pickleball/sports attire is fine, as long as it follows the GRAY OR PINK theme. Sponsored by DC TECH MICRO SERVICES, INC.";
    const parsed = parseSessionDescription(raw);

    expect(parsed.sponsor).toBe("DC TECH MICRO SERVICES, INC.");
    expect(parsed.blocks).toEqual([
      {
        type: "paragraph",
        text: "Please wear either GRAY or PINK tomorrow. 🩶🩷 Any comfortable pickleball/sports attire is fine, as long as it follows the GRAY OR PINK theme.",
      },
    ]);
  });

  it("preserves explicit paragraphs and bullet lists", () => {
    const raw = [
      "Theme: Gray or Pink",
      "",
      "- Bring your own paddle",
      "• Water provided",
      "* Sponsored by DC TECH",
    ].join("\n");
    const parsed = parseSessionDescription(raw);

    expect(parsed.sponsor).toBe("DC TECH");
    expect(parsed.blocks).toEqual([
      { type: "paragraph", text: "Theme: Gray or Pink" },
      { type: "list", items: ["Bring your own paddle", "Water provided"] },
    ]);
  });

  it("handles empty or plain descriptions without a sponsor", () => {
    expect(parseSessionDescription("")).toEqual({ blocks: [], sponsor: null });
    expect(parseSessionDescription("Open play for everyone.")).toEqual({
      blocks: [{ type: "paragraph", text: "Open play for everyone." }],
      sponsor: null,
    });
  });
});
