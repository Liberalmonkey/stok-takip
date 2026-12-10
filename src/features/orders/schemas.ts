import { z } from "zod";

export const ORDER_KINDS = ["purchase", "sales"] as const;
export type OrderKind = (typeof ORDER_KINDS)[number];

export const PO_STATUSES = ["draft", "ordered", "partial", "received", "closed", "cancelled"] as const;
export const SO_STATUSES = ["draft", "confirmed", "partial", "shipped", "closed", "cancelled"] as const;

const optText = (max: number) => z.string().trim().max(max).optional().transform((v) => v || undefined);
const optDate = z.iso.date().optional().or(z.literal("").transform(() => undefined));

export const orderLineSchema = z.object({
  variant_id: z.uuid(),
  description: optText(500),
  qty: z.coerce.number().positive().finite(),
  unit_price: z.coerce.number().min(0).finite(),
  discount_pct: z.coerce.number().min(0).max(100),
  tax_rate: z.coerce.number().min(0).max(100),
});

export const orderSchema = z.object({
  kind: z.enum(ORDER_KINDS),
  id: z.uuid().optional(),
  org_id: z.uuid(),
  partner_id: z.uuid(),
  warehouse_id: z.uuid(),
  currency: z.string().length(3).toUpperCase(),
  exchange_rate: z.coerce.number().positive().finite(),
  order_date: z.iso.date(),
  due_date: optDate,
  reference: optText(64),
  notes: optText(2000),
  lines: z.array(orderLineSchema).min(1).max(500),
});
export type OrderInput = z.input<typeof orderSchema>;

/** Goods receipt (PO) or shipment (SO) posting. */
export const fulfilSchema = z.object({
  kind: z.enum(ORDER_KINDS),
  order_id: z.uuid(),
  idempotency_key: z.string().min(8).max(64),
  note: optText(500),
  carrier: optText(100),
  tracking_no: optText(100),
  lines: z
    .array(
      z.object({
        line_id: z.uuid(),
        qty: z.coerce.number().positive().finite(),
        location_id: z.uuid(),
        lot_id: z.uuid().optional(),
        lot_no: optText(64),
        expiry_date: optDate,
        serial_nos: z.array(z.string().trim().min(1).max(128)).max(1000).optional(),
      }),
    )
    .min(1)
    .max(500),
});
export type FulfilInput = z.input<typeof fulfilSchema>;
