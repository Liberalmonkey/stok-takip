import "server-only";
import en from "@/i18n/messages/en.json";
import tr from "@/i18n/messages/tr.json";
import { IO_COLUMNS, type ImportKind } from "@/features/reports/datasets";
import type { EnumAliases, HeaderAliases } from "./normalize";
import { headerKey } from "./parse";

/** Extra header spellings people commonly use. Keys are already folded. */
const EXTRA: Record<string, string[]> = {
  sku: ["stokkodu", "urunkodu", "kod"],
  name: ["urunadi", "unvan", "adunvan", "firmaadi", "adsoyad"],
  barcode: ["ean", "gtin"],
  cost_price: ["alis", "maliyet", "alisfiyat"],
  sale_price: ["satis", "fiyat", "satisfiyat"],
  tax_rate: ["kdv", "kdvorani", "vat"],
  qty: ["adet", "miktar", "stok"],
  uom: ["olcubirimi"],
  tax_no: ["vkn", "tckn", "vergino", "vergitcno"],
  warehouse: ["depokodu"],
  location: ["lokasyonkodu", "raf"],
  expiry_date: ["skt", "sonkullanmatarihi"],
};

/** Short spellings people type instead of the full UI label. */
const ENUM_EXTRA: Record<string, string[]> = {
  stocked: ["stoklu", "stok", "urun", "mal"],
  consumable: ["sarf", "sarfmalzeme"],
  service: ["hizmet"],
  kit: ["set", "kit", "paket"],
  none: ["yok", "hayir", "takipyok", "no"],
  lot: ["lot", "parti", "batch"],
  serial: ["seri", "serino", "serial"],
  company: ["sirket", "firma", "tuzel", "kurumsal"],
  person: ["sahis", "kisi", "bireysel", "gercek"],
};

const enumAliases = (codes: Record<string, string>, ...labels: Record<string, string>[]) => {
  const out: Record<string, string> = {};
  for (const code of Object.keys(codes)) {
    for (const extra of ENUM_EXTRA[code] ?? []) out[extra] = code;
    out[headerKey(code)] = code;
    for (const l of labels) if (l[code]) out[headerKey(l[code])] = code;
  }
  return out;
};

/** Header and enum spellings the importer accepts, from both locales. */
export function importAliases() {
  const aliases = {} as Record<ImportKind, HeaderAliases>;
  for (const kind of Object.keys(IO_COLUMNS) as ImportKind[]) {
    aliases[kind] = Object.fromEntries(IO_COLUMNS[kind].map((c) => {
      const labels = [c.key, tr.io.col[c.key as keyof typeof tr.io.col], en.io.col[c.key as keyof typeof en.io.col], ...(EXTRA[c.key] ?? [])];
      return [c.key, [...new Set(labels.filter(Boolean).map(headerKey))]];
    }));
  }
  const kinds = { company: "company", person: "person" };
  const enums: Record<ImportKind, EnumAliases> = {
    products: {
      type: enumAliases(tr.productType, tr.productType, en.productType),
      tracking: enumAliases(tr.tracking, tr.tracking, en.tracking),
    },
    partners: { kind: enumAliases(kinds, { company: tr.partners.company, person: tr.partners.person }, { company: en.partners.company, person: en.partners.person }) },
    opening_stock: {},
  };
  return { aliases, enums };
}
