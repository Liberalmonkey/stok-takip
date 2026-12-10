import type { OrderFormLine } from "./components/order-form";
import type { OrderLine } from "./queries";

/** Converts saved order lines into editable form lines (VariantPicker needs a VariantHit-shaped value). */
export function draftLines(lines: OrderLine[]): OrderFormLine[] {
  return lines.map((l) => ({
    key: l.id,
    variant: {
      variant_id: l.variant_id, product_id: "", sku: l.sku, product_name: l.product_name, variant_name: l.variant_name,
      matched_barcode: null, exact: false, tracking: l.tracking, track_expiry: l.track_expiry, uom_code: l.uom_code,
      stockable: l.stockable, cost_price: l.unit_price, sale_price: l.unit_price, tax_rate: l.tax_rate,
    },
    description: l.description ?? "",
    qty: String(l.qty),
    unit_price: String(l.unit_price),
    discount_pct: String(l.discount_pct),
    tax_rate: String(l.tax_rate),
  }));
}
