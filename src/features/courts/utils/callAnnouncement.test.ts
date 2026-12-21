import { afterEach, describe, expect, it, vi } from "vitest";
import { buildCallAnnouncement, cancelAnnouncement, speakAnnouncement } from "./callAnnouncement";

afterEach(() => vi.unstubAllGlobals());

describe("buildCallAnnouncement", () => {
  it("announces a doubles matchup", () => {
    expect(buildCallAnnouncement("Court 2", ["Mark Aquino", "Joy Ramos"], ["Rico Tan", "Ana Lim"])).toEqual([
      "Court 2. Mark Aquino and Joy Ramos, versus Rico Tan and Ana Lim. Please proceed to Court 2.",
      "Again, Court 2: Mark Aquino, Joy Ramos, Rico Tan and Ana Lim.",
    ]);
  });

  it("announces singles", () => {
    expect(buildCallAnnouncement("Court 1", ["Mark"], ["Rico"])).toEqual([
      "Court 1. Mark, versus Rico. Please proceed to Court 1.",
      "Again, Court 1: Mark and Rico.",
    ]);
  });

  it("leaves out an empty team", () => {
    expect(buildCallAnnouncement("Court 3", ["Mark", "Joy"], [])).toEqual([
      "Court 3. Mark and Joy. Please proceed to Court 3.",
      "Again, Court 3: Mark and Joy.",
    ]);
  });
});

describe("speakAnnouncement", () => {
  it("returns false when speech is unavailable", () => {
    vi.stubGlobal("speechSynthesis", undefined);
    expect(speakAnnouncement(["hi"])).toBe(false);
  });

  it("cancels any announcement in progress, then says each part in order", () => {
    const calls: string[] = [];
    vi.stubGlobal("speechSynthesis", {
      cancel: () => calls.push("cancel"),
      speak: (u: { text: string }) => calls.push(u.text),
    });
    vi.stubGlobal(
      "SpeechSynthesisUtterance",
      class {
        lang = "";
        rate = 1;
        constructor(public text: string) {}
      }
    );
    expect(speakAnnouncement(["full", "short"])).toBe(true);
    expect(calls).toEqual(["cancel", "full", "short"]);
  });
});

describe("cancelAnnouncement", () => {
  it("stops an announcement in progress", () => {
    const calls: string[] = [];
    vi.stubGlobal("speechSynthesis", { cancel: () => calls.push("cancel"), speak: () => calls.push("speak") });
    cancelAnnouncement();
    expect(calls).toEqual(["cancel"]);
  });

  it("does nothing when speech is unavailable", () => {
    vi.stubGlobal("speechSynthesis", undefined);
    expect(() => cancelAnnouncement()).not.toThrow();
  });
});
