import { z } from "zod";

export const PRODUCT_TYPES = ["stocked", "consumable", "service", "kit"] as const;
export const TRACKING_TYPES = ["none", "lot", "serial"] as const;
export const SYMBOLOGIES = ["ean13", "ean8", "upca", "code128", "qr", "other"] as const;

const money = z.coerce.number().min(0).max(1e12);

export const barcodeSchema = z.object({
  barcode: z.string().trim().min(1).max(128),
  symbology: z.enum(SYMBOLOGIES),
  pack_qty: z.coerce.number().positive().default(1),
});

export const variantSchema = z.object({
  id: z.string().uuid().optional().or(z.literal("")),
  sku: z.string().trim().min(1).max(64),
  name: z.string().trim().max(120).optional(),
  option_values: z.record(z.string(), z.string()).default({}),
  cost_price: money,
  sale_price: money,
  reorder_point: money,
  reorder_qty: money,
  is_default: z.boolean().default(false),
  barcodes: z.array(barcodeSchema).default([]),
});

export const attributeSchema = z.object({
  name: z.string().trim().max(40),
  values: z.array(z.string().trim().min(1).max(40)).default([]),
});

export const productSchema = z
  .object({
    id: z.string().uuid().optional().or(z.literal("")),
    org_id: z.string().uuid(),
    name: z.string().trim().min(1).max(200),
    description: z.string().trim().max(5000).optional(),
    type: z.enum(PRODUCT_TYPES),
    category_id: z.string().uuid().nullable(),
    brand_id: z.string().uuid().nullable(),
    base_uom_id: z.string().uuid(),
    tax_rate_id: z.string().uuid().nullable(),
    tracking: z.enum(TRACKING_TYPES),
    track_expiry: z.boolean(),
    is_active: z.boolean(),
    // Incomplete attribute rows are dropped instead of blocking the save.
    attributes: z
      .array(attributeSchema)
      .default([])
      .transform((list) => list.filter((a) => a.name && a.values.length)),
    custom: z.record(z.string(), z.unknown()).default({}),
    variants: z.array(variantSchema).min(1),
  })
  .superRefine((p, ctx) => {
    const skus = new Set<string>();
    const codes = new Set<string>();
    p.variants.forEach((v, i) => {
      const sku = v.sku.toLowerCase();
      if (skus.has(sku)) ctx.addIssue({ code: "custom", path: ["variants", i, "sku"], message: "duplicate" });
      skus.add(sku);
      v.barcodes.forEach((b, j) => {
        if (codes.has(b.barcode)) ctx.addIssue({ code: "custom", path: ["variants", i, "barcodes", j], message: "duplicate" });
        codes.add(b.barcode);
      });
    });
  });

export type ProductInput = z.input<typeof productSchema>;
export type ProductPayload = z.output<typeof productSchema>;
