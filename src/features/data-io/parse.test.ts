import { describe, expect, it } from "vitest";
import { headerKey, parseBool, parseDate, parseNumber } from "./parse";

describe("parseNumber", () => {
  it.each([
    ["1.234,56", 1234.56], ["1,234.56", 1234.56], ["12,5", 12.5], ["12.5", 12.5], ["1.000", 1000],
    ["1.000.000", 1000000], ["1,000,000", 1000000], ["-3,25", -3.25], ["₺ 149,90", 149.9], ["20%", 20], [7, 7], ["0", 0],
  ])("%s → %s", (raw, expected) => expect(parseNumber(raw)).toBe(expected));
  it("blank → null, garbage → undefined", () => {
    expect(parseNumber("  ")).toBeNull();
    expect(parseNumber(null)).toBeNull();
    expect(parseNumber("abc")).toBeUndefined();
    expect(parseNumber("1,2,3")).toBeUndefined();
  });
});

describe("parseBool / parseDate / headerKey", () => {
  it("reads Turkish and English yes/no", () => {
    expect(parseBool("Evet")).toBe(true);
    expect(parseBool("HAYIR")).toBe(false);
    expect(parseBool("x")).toBe(true);
    expect(parseBool("belki")).toBeUndefined();
  });
  it("reads ISO and Turkish dates, rejects impossible ones", () => {
    expect(parseDate("2027-03-01")).toBe("2027-03-01");
    expect(parseDate("1.3.2027")).toBe("2027-03-01");
    expect(parseDate("31/12/2026")).toBe("2026-12-31");
    expect(parseDate("31.02.2027")).toBeUndefined();
  });
  it("folds headers", () => {
    expect(headerKey("Satış Fiyatı")).toBe("satisfiyati");
    expect(headerKey("  KDV % ")).toBe("kdv");
  });
});
