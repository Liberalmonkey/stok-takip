import { describe, expect, it } from "vitest";
import { IO_COLUMNS } from "@/features/reports/datasets";
import { mapHeaders, normalizeRows } from "./normalize";
import { headerKey } from "./parse";

const aliases = {
  sku: ["sku", "stokkodu"], name: ["name", "ad", "urunadi"], sale_price: ["saleprice", "satisfiyati"],
  track_expiry: ["trackexpiry", "skttakibi"], type: ["type", "tur"], category: ["category", "kategori"],
};
const enums = { type: { stocked: "stocked", stoklu: "stocked", hizmet: "service", service: "service" } };

describe("import normalization", () => {
  it("maps Turkish headers, ignores unknown ones and reports missing required columns", () => {
    const m = mapHeaders(["Stok Kodu", "Ürün Adı", "Renk"], IO_COLUMNS.products, aliases, "products");
    expect(m.index).toEqual({ sku: 0, name: 1 });
    expect(m.ignored).toEqual(["Renk"]);
    expect(mapHeaders(["Ad"], IO_COLUMNS.products, aliases, "products").missing).toEqual(["sku"]);
  });

  it("types cells, maps enum labels, skips blank rows and keeps spreadsheet line numbers", () => {
    const sheet = {
      headers: ["SKU", "Ad", "Satış Fiyatı", "SKT Takibi", "Tür", "Kategori"],
      rows: [
        ["A1", "Peynir", "1.234,50", "Evet", "Stoklu", "Gıda › Süt"],
        ["", "", "", "", "", ""],
        ["A2", "Hizmet", "abc", "belki", "Uçan", null],
      ],
    };
    const m = mapHeaders(sheet.headers, IO_COLUMNS.products, aliases, "products");
    const { rows, lines, errors } = normalizeRows(sheet, IO_COLUMNS.products, m, enums);
    expect(rows[0]).toEqual({ sku: "A1", name: "Peynir", sale_price: 1234.5, track_expiry: true, type: "stocked", category: "Gıda > Süt" });
    expect(rows[1].sale_price).toBe("abc"); // server reports invalid_number
    expect(lines).toEqual([2, 4]);
    expect(errors).toEqual([
      { line: 4, field: "type", code: "invalid_value" },
      { line: 4, field: "track_expiry", code: "invalid_value" },
    ]);
    expect(headerKey("Uçan")).toBe("ucan");
  });
});
