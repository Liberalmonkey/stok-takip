import { describe, expect, it } from "vitest";
import { auditChanges, auditLabel, showValue } from "./diff";

describe("audit diff", () => {
  it("lists changed fields only and ignores timestamps", () => {
    expect(auditChanges(
      { name: "A", sale_price: 10, updated_at: "x", custom: { a: 1 } },
      { name: "A", sale_price: 12, updated_at: "y", custom: { a: 2 } },
    )).toEqual([
      { field: "sale_price", before: 10, after: 12 },
      { field: "custom", before: { a: 1 }, after: { a: 2 } },
    ]);
  });
  it("treats inserts and deletes as all fields", () => {
    expect(auditChanges(null, { name: "B", id: "1" })).toEqual([{ field: "name", before: null, after: "B" }]);
  });
  it("picks a readable label", () => {
    expect(auditLabel(null, { number: "PO-1", name: "x" })).toBe("PO-1");
    expect(auditLabel({ sku: "S1" }, null)).toBe("S1");
    expect(showValue(null)).toBe("—");
  });
});
