import { describe, expect, it } from "vitest";
import { detectSymbology, ean13CheckDigit, generateInternalEan13, isValidEan13, isValidEan8 } from "./barcode";

describe("barcode", () => {
  it("computes EAN-13 check digits", () => {
    expect(ean13CheckDigit("400638133393")).toBe(1);
    expect(isValidEan13("4006381333931")).toBe(true);
    expect(isValidEan13("4006381333932")).toBe(false);
  });
  it("validates EAN-8", () => {
    expect(isValidEan8("96385074")).toBe(true);
    expect(isValidEan8("96385075")).toBe(false);
  });
  it("generates valid internal EAN-13 codes", () => {
    for (let i = 0; i < 50; i++) {
      const c = generateInternalEan13();
      expect(c).toMatch(/^2\d{12}$/);
      expect(isValidEan13(c)).toBe(true);
    }
  });
  it("detects symbology", () => {
    expect(detectSymbology("4006381333931")).toBe("ean13");
    expect(detectSymbology("ABC-123")).toBe("code128");
  });
});
