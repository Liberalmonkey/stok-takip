import { describe, expect, it } from "vitest";
import { lineAmounts } from "./totals";

describe("lineAmounts", () => {
  it("applies discount before VAT", () => {
    expect(lineAmounts(5, 8, 10, 20)).toEqual({ net: 36, tax: 7.2 });
  });
  it("treats invalid input as zero", () => {
    expect(lineAmounts(Number.NaN, 10, 0, 20)).toEqual({ net: 0, tax: 0 });
  });
});
