import { z } from "zod";

export const DOC_KINDS = ["receipt", "issue", "adjustment", "opening"] as const;
export const ADJUST_REASONS = ["damage", "loss", "found", "correction", "expired", "sample", "other"] as const;
export const MOVEMENT_TYPES = [
  "opening", "receipt", "issue", "transfer_out", "transfer_in", "adjustment", "count",
  "return_in", "return_out", "production_consume", "production_output", "reversal",
] as const;

const qty = z.coerce.number().finite();
const optText = (max: number) => z.string().trim().max(max).optional().transform((v) => v || undefined);

export const stockLineSchema = z.object({
  variant_id: z.uuid(),
  location_id: z.uuid(),
  qty,
  mode: z.enum(["delta", "set"]).optional(),
  unit_cost: z.coerce.number().min(0).optional(),
  lot_id: z.uuid().optional(),
  lot_no: optText(64),
  expiry_date: z.iso.date().optional().or(z.literal("").transform(() => undefined)),
  serial_nos: z.array(z.string().trim().min(1).max(128)).max(1000).optional(),
});

export const stockDocumentSchema = z.object({
  org_id: z.uuid(),
  warehouse_id: z.uuid(),
  kind: z.enum(DOC_KINDS),
  reason_code: optText(32),
  note: optText(500),
  idempotency_key: z.string().min(8).max(100),
  lines: z.array(stockLineSchema).min(1).max(500),
});
export type StockDocumentInput = z.input<typeof stockDocumentSchema>;

export const transferSchema = z.object({
  org_id: z.uuid(),
  from_warehouse_id: z.uuid(),
  to_warehouse_id: z.uuid(),
  note: optText(500),
  idempotency_key: z.string().min(8).max(100),
  dispatch: z.boolean().default(false),
  lines: z
    .array(
      z.object({
        variant_id: z.uuid(),
        from_location_id: z.uuid(),
        to_location_id: z.uuid(),
        qty: z.coerce.number().positive(),
        lot_id: z.uuid().optional(),
        serial_nos: z.array(z.string().trim().min(1)).optional(),
      }),
    )
    .min(1)
    .max(500),
});
export type TransferInput = z.input<typeof transferSchema>;

export const countCreateSchema = z.object({
  org_id: z.uuid(),
  warehouse_id: z.uuid(),
  location_id: z.uuid().optional(),
  category_id: z.uuid().optional(),
  note: optText(500),
});
