import { describe, it, expect } from "vitest";
import { isCompanyEmail } from "./companyEmail";

describe("isCompanyEmail", () => {
  it("accepts company addresses in any casing, padded", () => {
    expect(isCompanyEmail("juan@dctechmicro.com")).toBe(true);
    expect(isCompanyEmail(" Juan@DCTechMicro.com ")).toBe(true);
  });

  it("refuses everything else", () => {
    for (const email of ["juan@gmail.com", "guest_1@dctechmicro.local", "juan@dctechmicro.com.ph", "@dctechmicro.com"]) {
      expect(isCompanyEmail(email)).toBe(false);
    }
  });
});
