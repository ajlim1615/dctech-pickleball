import { describe, it, expect } from "vitest";
import {
  buildEventDetailsTagFromFormData,
  detectThemeSwatches,
  extractEventDetailsFromFormData,
  isPaidSession,
} from "./eventDetails";
import {
  cleanSessionDescription,
  encodeEventDetailsTag,
  hasEventDetails,
  mergeSessionDescription,
  parseEventDetails,
  parseMaxPlayers,
  parseSessionMetadata,
  setSessionCourtCount,
  setSessionCourtNames,
} from "@/lib/utils";

describe("session event details — full scenario matrix", () => {
  it("extracts and sanitizes all optional event fields from FormData", () => {
    const fd = new FormData();
    fd.set("theme", "  Gray or Pink <b>night</b>  ");
    fd.set("fee", "₱150 / player");
    fd.set("paymentName", "  Juan Dela Cruz ");
    fd.set("paymentInfo", "GCash 0917-123-4567");
    fd.set("inclusions", "Court fee, Pickleballs, Drinking water, court fee");
    fd.set("whatToBring", "Own paddle, towel");
    fd.set("sponsor", "DC TECH");

    const details = extractEventDetailsFromFormData(fd);
    expect(details).toEqual({
      theme: "Gray or Pink night",
      fee: "₱150 / player",
      paymentName: "Juan Dela Cruz",
      paymentInfo: "GCash 0917-123-4567",
      inclusions: ["Court fee", "Pickleballs", "Drinking water"],
      whatToBring: "Own paddle, towel",
      sponsor: "DC TECH",
    });

    const tag = buildEventDetailsTagFromFormData(fd);
    expect(parseSessionMetadata(`Notes ${tag}`).eventDetails).toEqual(details);
  });

  it("handles unicode, emojis, quotes, brackets, colons, and percent signs safely", () => {
    const fd = new FormData();
    fd.set("theme", `Gray & Pink 🩶🩷 [Dress Code: "All-In" 100%]`);
    fd.set("fee", "₱150 (50% off for staff) / Free for guests");
    fd.set("paymentInfo", "GCash: 0917-000-0000 (Juan's acct) — 100% refundable");
    fd.set("inclusions", "Court fee [4h], Balls (Franklin X-40), Water & Ice");
    fd.set("whatToBring", `Paddle, "non-marking" shoes, extra shirt`);
    fd.set("sponsor", "DC TECH MICRO SERVICES, INC.");

    const tag = buildEventDetailsTagFromFormData(fd);
    const fullDesc = `See you at the courts! [matching_mode:balanced] [courts:4] ${tag}`;
    const meta = parseSessionMetadata(fullDesc);

    expect(meta.cleanDescription).toBe("See you at the courts!");
    expect(meta.courtCount).toBe(4);
    expect(meta.matchingMode).toBe("balanced");
    expect(meta.eventDetails).toEqual({
      theme: `Gray & Pink 🩶🩷 [Dress Code: "All-In" 100%]`,
      fee: "₱150 (50% off for staff) / Free for guests",
      paymentInfo: "GCash: 0917-000-0000 (Juan's acct) — 100% refundable",
      inclusions: ["Court fee [4h]", "Balls (Franklin X-40)", "Water & Ice"],
      whatToBring: `Paddle, "non-marking" shoes, extra shirt`,
      sponsor: "DC TECH MICRO SERVICES, INC.",
    });
  });

  it("strips XSS script tags, HTML tags, and javascript: protocols", () => {
    const fd = new FormData();
    fd.set("theme", `<script>alert(1)</script>Neon Night`);
    fd.set("fee", `<img src=x onerror=alert(1)>₱200`);
    fd.set("paymentInfo", `javascript:alert(1) Pay on site`);
    fd.set("inclusions", `<b>Court fee</b>, <script>bad()</script>Water`);
    fd.set("sponsor", `<a href="javascript:evil()">Acme</a>`);

    const details = extractEventDetailsFromFormData(fd);
    expect(details.theme).toBe("Neon Night");
    expect(details.fee).toBe("₱200");
    expect(details.paymentInfo).toBe("alert(1) Pay on site");
    expect(details.inclusions).toEqual(["Court fee", "Water"]);
    expect(details.sponsor).toBe("Acme");
  });

  it("enforces field length limits and max 12 inclusions", () => {
    const fd = new FormData();
    fd.set("theme", "A".repeat(200));
    fd.set("fee", "B".repeat(200));
    fd.set("paymentInfo", "C".repeat(300));
    fd.set("whatToBring", "D".repeat(300));
    fd.set("sponsor", "E".repeat(200));
    fd.set(
      "inclusions",
      Array.from({ length: 20 }, (_, i) => `Item ${i + 1}`).join(", ")
    );

    const details = extractEventDetailsFromFormData(fd);
    expect(details.theme?.length).toBe(120);
    expect(details.fee?.length).toBe(120);
    expect(details.paymentInfo?.length).toBe(200);
    expect(details.whatToBring?.length).toBe(200);
    expect(details.sponsor?.length).toBe(120);
    expect(details.inclusions?.length).toBe(12);
  });

  it("returns empty object and empty tag when all fields are blank", () => {
    const fd = new FormData();
    fd.set("theme", "   ");
    fd.set("fee", "");
    fd.set("inclusions", " , , \n ");
    expect(extractEventDetailsFromFormData(fd)).toEqual({});
    expect(hasEventDetails(extractEventDetailsFromFormData(fd))).toBe(false);
    expect(buildEventDetailsTagFromFormData(fd)).toBe("");
  });

  it("handles corrupted or malformed event_details tags without throwing", () => {
    expect(parseEventDetails("%E0%A4%A")).toEqual({});
    expect(parseEventDetails("not-json")).toEqual({});
    expect(parseEventDetails(encodeURIComponent("[]"))).toEqual({});
    expect(parseEventDetails(encodeURIComponent("null"))).toEqual({});
    expect(parseEventDetails(encodeURIComponent(`{"theme":123,"inclusions":"not-array"}`))).toEqual({});

    const corruptedDesc = "Regular notes [event_details:%E0%A4%A] [courts:4]";
    const meta = parseSessionMetadata(corruptedDesc);
    expect(meta.eventDetails).toEqual({});
    expect(meta.courtCount).toBe(4);
    expect(cleanSessionDescription(corruptedDesc)).toBe("Regular notes");
  });

  it("preserves event_details across inline description edits, court count changes, and court renames", () => {
    const tag = encodeEventDetailsTag({
      theme: "All White",
      fee: "Free",
      inclusions: ["Court fee", "Pickleballs"],
    });
    const original = `Initial notes [matching_mode:balanced] [ranked:true] [courts:4] ${tag}`;

    // 1. Inline description update
    const afterNoteEdit = mergeSessionDescription(original, "New announcement");
    expect(parseSessionMetadata(afterNoteEdit).cleanDescription).toBe("New announcement");
    expect(parseSessionMetadata(afterNoteEdit).eventDetails).toEqual({
      theme: "All White",
      fee: "Free",
      inclusions: ["Court fee", "Pickleballs"],
    });

    // 2. Court count update
    const afterCourtCount = setSessionCourtCount(afterNoteEdit, 6);
    expect(parseSessionMetadata(afterCourtCount).courtCount).toBe(6);
    expect(parseSessionMetadata(afterCourtCount).eventDetails).toEqual({
      theme: "All White",
      fee: "Free",
      inclusions: ["Court fee", "Pickleballs"],
    });

    // 3. Court rename
    const afterCourtRename = setSessionCourtNames(afterCourtCount, { "1": "Center Court" });
    const finalMeta = parseSessionMetadata(afterCourtRename);
    expect(finalMeta.courtNames).toEqual({ "1": "Center Court" });
    expect(finalMeta.courtCount).toBe(6);
    expect(finalMeta.cleanDescription).toBe("New announcement");
    expect(finalMeta.eventDetails).toEqual({
      theme: "All White",
      fee: "Free",
      inclusions: ["Court fee", "Pickleballs"],
    });
  });

  it("parses maxPlayers safely without ever returning NaN", () => {
    expect(parseMaxPlayers(null)).toBeNull();
    expect(parseMaxPlayers(undefined)).toBeNull();
    expect(parseMaxPlayers("")).toBeNull();
    expect(parseMaxPlayers("   ")).toBeNull();
    expect(parseMaxPlayers("abc")).toBeNull();
    expect(parseMaxPlayers("0")).toBe(2);
    expect(parseMaxPlayers("1")).toBe(2);
    expect(parseMaxPlayers("24")).toBe(24);
    expect(parseMaxPlayers("999")).toBe(200);
  });

  it("supports Everyone vs Men / Women split theme modes and detects color swatches", () => {
    const splitFd = new FormData();
    splitFd.set("themeMode", "split");
    splitFd.set("theme", "Ignored legacy theme");
    splitFd.set("themeMen", "Blue");
    splitFd.set("themeWomen", "Pink");
    const splitDetails = extractEventDetailsFromFormData(splitFd);
    expect(splitDetails).toEqual({ themeMen: "Blue", themeWomen: "Pink" });
    expect(hasEventDetails(splitDetails)).toBe(true);

    const everyoneFd = new FormData();
    everyoneFd.set("themeMode", "everyone");
    everyoneFd.set("theme", "Gray or Pink");
    everyoneFd.set("themeMen", "Ignored");
    everyoneFd.set("themeWomen", "Ignored");
    expect(extractEventDetailsFromFormData(everyoneFd)).toEqual({ theme: "Gray or Pink" });

    expect(detectThemeSwatches("Blue")).toEqual(["#3b82f6"]);
    expect(detectThemeSwatches("Dark Blue")).toEqual(["#1e3a8a"]);
    expect(detectThemeSwatches("Light Blue & Pink")).toEqual(["#38bdf8", "#ec4899"]);
    expect(detectThemeSwatches("Gray or Pink")).toEqual(["#94a3b8", "#ec4899"]);
    expect(detectThemeSwatches("Sports attire")).toEqual([]);
  });

  it("accepts valid HTTPS paymentQrUrl and rejects javascript: or data: URLs", () => {
    const validFd = new FormData();
    validFd.set("paymentQrUrl", "https://example.supabase.co/storage/v1/object/public/session-qr/qr-123.png");
    const valid = extractEventDetailsFromFormData(validFd);
    expect(valid.paymentQrUrl).toBe("https://example.supabase.co/storage/v1/object/public/session-qr/qr-123.png");
    expect(hasEventDetails(valid)).toBe(true);

    const dataFd = new FormData();
    dataFd.set("paymentQrUrl", "data:image/png;base64,AAAA");
    expect(extractEventDetailsFromFormData(dataFd).paymentQrUrl).toBeUndefined();

    const jsFd = new FormData();
    jsFd.set("paymentQrUrl", "javascript:alert(1)");
    expect(extractEventDetailsFromFormData(jsFd).paymentQrUrl).toBeUndefined();
  });

  it("identifies paid vs free sessions accurately", () => {
    expect(isPaidSession({})).toBe(false);
    expect(isPaidSession({ fee: "Free" })).toBe(false);
    expect(isPaidSession({ fee: "FREE" })).toBe(false);
    expect(isPaidSession({ fee: "₱0" })).toBe(false);
    expect(isPaidSession({ fee: "₱150.00 / head" })).toBe(true);
    expect(isPaidSession({ paymentInfo: "GCash 0917-123-4567" })).toBe(true);
    expect(isPaidSession({ paymentQrUrl: "https://example.com/qr.png" })).toBe(true);
  });
});
