import { describe, it, expect } from "vitest";
import { parseTypedScore } from "./parseTypedScore";

describe("parseTypedScore", () => {
  it("accepts whole numbers from 0 to 15", () => {
    expect(parseTypedScore("0")).toBe(0);
    expect(parseTypedScore("11")).toBe(11);
    expect(parseTypedScore(" 15 ")).toBe(15);
  });

  it("rejects anything above 15", () => {
    expect(parseTypedScore("16")).toBeNull();
    expect(parseTypedScore("99")).toBeNull();
    expect(parseTypedScore("1000")).toBeNull();
  });

  it("rejects blanks, decimals, negatives and letters", () => {
    expect(parseTypedScore("")).toBeNull();
    expect(parseTypedScore("   ")).toBeNull();
    expect(parseTypedScore("7.5")).toBeNull();
    expect(parseTypedScore("-1")).toBeNull();
    expect(parseTypedScore("abc")).toBeNull();
    expect(parseTypedScore("1e1")).toBeNull();
  });
});
