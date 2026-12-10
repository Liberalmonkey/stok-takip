/** Column definitions shared by report tables, CSV/XLSX export and import templates. */

export type ColType = "text" | "code" | "qty" | "money" | "pct" | "int" | "num" | "date" | "datetime" | "bool";
/** `label` is an i18n key under `io.col`. */
export type Column = { key: string; label: string; type: ColType };

const c = (key: string, type: ColType = "text", label = key): Column => ({ key, label, type });

/** Import/export round-trip columns. Header labels are matched back by the importer. */
export const IO_COLUMNS = {
  products: [
    c("sku", "code"), c("name"), c("category"), c("brand"), c("uom", "code"), c("barcode", "code"),
    c("cost_price", "money"), c("sale_price", "money"), c("tax_rate", "num"), c("reorder_point", "qty"),
    c("reorder_qty", "qty"), c("type", "code"), c("tracking", "code"), c("track_expiry", "bool"), c("description"),
  ],
  partners: [
    c("code", "code"), c("name"), c("kind", "code"), c("is_supplier", "bool"), c("is_customer", "bool"),
    c("tax_no", "code"), c("tax_office"), c("email"), c("phone"), c("contact_name"), c("address"),
    c("currency", "code"), c("payment_terms_days", "int"), c("credit_limit", "money"), c("notes"),
  ],
  opening_stock: [
    c("sku", "code"), c("warehouse", "code"), c("location", "code"), c("qty", "qty"),
    c("unit_cost", "money"), c("lot_no", "code"), c("expiry_date", "date"),
  ],
} satisfies Record<string, Column[]>;

export type ImportKind = keyof typeof IO_COLUMNS;
export const IMPORT_KINDS = Object.keys(IO_COLUMNS) as ImportKind[];
export const REQUIRED_COLUMNS: Record<ImportKind, string[]> = {
  products: ["sku"],
  partners: ["name"],
  opening_stock: ["sku", "warehouse", "qty"],
};

/** Read-only report datasets (also exportable). */
export const REPORT_COLUMNS = {
  stock: [
    c("sku", "code"), c("product_name"), c("variant_name"), c("warehouse_code", "code"), c("uom_code", "code"),
    c("on_hand", "qty"), c("reserved", "qty"), c("available", "qty"), c("avg_cost", "money"), c("stock_value", "money"),
    c("reorder_point", "qty"),
  ],
  movements: [
    c("performed_at", "datetime"), c("movement_type", "code"), c("sku", "code"), c("product_name"),
    c("warehouse_code", "code"), c("location_code", "code"), c("lot_no", "code"), c("qty", "qty"),
    c("unit_cost", "money"), c("total_cost", "money"), c("source_number", "code"), c("reason_code", "code"),
    c("performed_by_name"),
  ],
  valuation: [
    c("warehouse_code", "code"), c("warehouse_name"), c("category_name"), c("items", "int"), c("qty", "qty"), c("value", "money"),
  ],
  turnover: [
    c("sku", "code"), c("product_name"), c("variant_name"), c("on_hand", "qty"), c("stock_value", "money"),
    c("out_qty", "qty"), c("cogs", "money"), c("turnover", "num"), c("days_of_cover", "num"),
  ],
  dead_stock: [
    c("sku", "code"), c("product_name"), c("variant_name"), c("warehouse_code", "code"), c("on_hand", "qty"),
    c("stock_value", "money"), c("last_out_at", "date"), c("last_in_at", "date"), c("idle_days", "int"),
  ],
  margin: [
    c("sku", "code"), c("product_name"), c("variant_name"), c("qty", "qty"), c("revenue", "money"),
    c("cost", "money"), c("margin", "money"), c("margin_pct", "pct"),
  ],
} satisfies Record<string, Column[]>;

export type ReportKind = keyof typeof REPORT_COLUMNS;
export type ExportKind = ReportKind | "products" | "partners";
export const EXPORT_KINDS: ExportKind[] = [...(Object.keys(REPORT_COLUMNS) as ReportKind[]), "products", "partners"];
/** Reports that take a date range. */
export const RANGED: ReadonlySet<ExportKind> = new Set(["movements", "turnover", "margin"]);

export const columnsFor = (kind: ExportKind | ImportKind): Column[] =>
  kind in REPORT_COLUMNS ? REPORT_COLUMNS[kind as ReportKind] : IO_COLUMNS[kind as ImportKind];

export type Row = Record<string, string | number | boolean | null>;
