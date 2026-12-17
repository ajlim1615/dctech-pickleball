import { describe, it, expect } from "vitest";
import {
  formatRating,
  formatScore,
  cn,
  parseSessionMetadata,
  cleanSessionDescription,
  parseSkillSpread,
  setSessionCourtNames,
  setSessionCourtCount,
  applySessionCourtNames,
  mergeSessionDescription,
  encodeEventDetailsTag,
  parseInclusionsInput,
  hasEventDetails,
} from "./utils";

describe("utils", () => {
  it("formats rating properly", () => {
    expect(formatRating(3.5)).toBe("3.50");
    expect(formatRating("4.123")).toBe("4.12");
    expect(formatRating(null)).toBe("3.00");
  });

  it("formats match score properly", () => {
    expect(formatScore(11, 9)).toBe("11 - 9");
  });

  it("merges class names correctly", () => {
    expect(cn("bg-red-500", "p-4", false && "hidden")).toBe("bg-red-500 p-4");
  });

  it("parses session metadata correctly with defaults", () => {
    const defaultMeta = parseSessionMetadata(null);
    expect(defaultMeta.matchingMode).toBe("balanced");
    expect(defaultMeta.isRanked).toBe(true);
    expect(defaultMeta.targetPoints).toBe(11);
  });

  it("parses custom metadata for casual and 6-point speed play", () => {
    const raw = "Fun friday open play [matching_mode:social_mixer] [ranked:false] [target_points:6]";
    const meta = parseSessionMetadata(raw);
    expect(meta.matchingMode).toBe("social_mixer");
    expect(meta.isRanked).toBe(false);
    expect(meta.targetPoints).toBe(6);

    const clean = cleanSessionDescription(raw);
    expect(clean).toBe("Fun friday open play");
  });

  it("reads each session's own court count, and hides the tag from the description", () => {
    const meta = parseSessionMetadata("Sports day [matching_mode:balanced] [courts:4]");
    expect(meta.courtCount).toBe(4);
    expect(meta.cleanDescription).toBe("Sports day");
    expect(parseSessionMetadata("[courts:2]").courtCount).toBe(2);
    // Older sessions never saved one
    expect(parseSessionMetadata("[matching_mode:balanced]").courtCount).toBeNull();
    // Clamped to a sane range
    expect(parseSessionMetadata("[courts:40]").courtCount).toBe(12);
    expect(parseSessionMetadata("[courts:0]").courtCount).toBe(1);
  });

  it("allows partners only when the admin turned it on", () => {
    expect(parseSessionMetadata("[matching_mode:balanced]").allowPartners).toBe(false);
    expect(parseSessionMetadata("[partners:false]").allowPartners).toBe(false);
    const meta = parseSessionMetadata("Bring a buddy [partners:true]");
    expect(meta.allowPartners).toBe(true);
    expect(meta.cleanDescription).toBe("Bring a buddy");
  });

  it("parses the win-by rule, defaulting by target points for older sessions", () => {
    expect(parseSessionMetadata("[target_points:11]").winByTwo).toBe(true);
    expect(parseSessionMetadata("[target_points:6]").winByTwo).toBe(false);
    expect(parseSessionMetadata("[target_points:11] [win_by:1]").winByTwo).toBe(false);
    expect(parseSessionMetadata("[target_points:6] [win_by:2]").winByTwo).toBe(true);
    expect(cleanSessionDescription("Open play [target_points:11] [win_by:1]")).toBe("Open play");
  });

  it("parses skill spread with default and clamp", () => {
    expect(parseSessionMetadata("[matching_mode:skill_separated] [skill_spread:1.25]").skillSpread).toBe(1.25);
    expect(parseSessionMetadata("[matching_mode:balanced]").skillSpread).toBe(0.75);
    expect(parseSkillSpread("9")).toBe(2);
    expect(parseSkillSpread("abc")).toBe(0.75);
  });

  it("strips the skill spread tag", () =>
    expect(cleanSessionDescription("Fun night [skill_spread:0.5]")).toBe("Fun night"));

  it("stores, parses, and applies per-session court names without leaking into description", () => {
    const base = "DC TECH Sports Day [matching_mode:balanced] [courts:2]";
    const updated = setSessionCourtNames(base, { "1": "Alpha Court", "2": "Beta [VIP]" });
    const meta = parseSessionMetadata(updated);

    expect(meta.cleanDescription).toBe("DC TECH Sports Day");
    expect(meta.courtCount).toBe(2);
    expect(meta.courtNames).toEqual({ "1": "Alpha Court", "2": "Beta [VIP]" });

    const merged = mergeSessionDescription(updated, "Updated notes");
    expect(parseSessionMetadata(merged).courtNames).toEqual({ "1": "Alpha Court", "2": "Beta [VIP]" });
    expect(parseSessionMetadata(merged).cleanDescription).toBe("Updated notes");

    const renamed = applySessionCourtNames(
      [
        { id: "c1", name: "Court 1", sort_order: 1 },
        { id: "c2", name: "Court 2", sort_order: 2 },
      ],
      meta.courtNames
    );
    expect(renamed.map((c) => c.name)).toEqual(["Alpha Court", "Beta [VIP]"]);
  });

  it("updates [courts:N] while preserving other metadata and description", () => {
    const base = "Friday Play [matching_mode:balanced] [courts:4] [ranked:true]";
    const updated = setSessionCourtCount(base, 6);
    const meta = parseSessionMetadata(updated);
    expect(meta.courtCount).toBe(6);
    expect(meta.cleanDescription).toBe("Friday Play");
    expect(meta.isRanked).toBe(true);
    expect(parseSessionMetadata(setSessionCourtCount(base, 99)).courtCount).toBe(12);
    expect(parseSessionMetadata(setSessionCourtCount(base, 0)).courtCount).toBe(1);
  });

  it("encodes, parses, strips, and preserves session event details metadata", () => {
    const tag = encodeEventDetailsTag({
      theme: "Gray or Pink [Special]",
      fee: "₱150 / player",
      paymentInfo: "GCash 0917-000-0000",
      inclusions: ["Court fee", "Pickleballs", "court fee", " Drinking water "],
      whatToBring: "Own paddle, court shoes",
      sponsor: "DC TECH MICRO SERVICES, INC.",
    });
    expect(tag).toMatch(/^\[event_details:.+\]$/);

    const raw = `Open play notes [matching_mode:balanced] [courts:4] ${tag}`;
    const meta = parseSessionMetadata(raw);

    expect(meta.cleanDescription).toBe("Open play notes");
    expect(meta.eventDetails).toEqual({
      theme: "Gray or Pink [Special]",
      fee: "₱150 / player",
      paymentInfo: "GCash 0917-000-0000",
      inclusions: ["Court fee", "Pickleballs", "Drinking water"],
      whatToBring: "Own paddle, court shoes",
      sponsor: "DC TECH MICRO SERVICES, INC.",
    });
    expect(hasEventDetails(meta.eventDetails)).toBe(true);

    // Inline description updates must preserve event_details
    const merged = mergeSessionDescription(raw, "Updated notes");
    expect(parseSessionMetadata(merged).cleanDescription).toBe("Updated notes");
    expect(parseSessionMetadata(merged).eventDetails).toEqual(meta.eventDetails);

    // Empty event details produces no tag
    expect(encodeEventDetailsTag({ theme: "  ", inclusions: [] })).toBe("");
    expect(hasEventDetails(parseSessionMetadata("Plain session").eventDetails)).toBe(false);
    expect(parseInclusionsInput("Court fee, Pickleballs\nWater, pickleballs")).toEqual([
      "Court fee",
      "Pickleballs",
      "Water",
    ]);
  });
});
