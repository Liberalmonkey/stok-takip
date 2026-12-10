"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { PackageCheck, Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { listLotStock, type LotStock } from "@/features/stock/actions";
import { formatDate, formatQty } from "@/lib/format";
import { fulfilOrder } from "../actions";
import type { OrderLine } from "../queries";
import type { FulfilInput, OrderKind } from "../schemas";

type Row = { qty: string; location: string; lotId: string; lotNo: string; expiry: string; serials: string };
const num = (s: string) => Number(String(s).replace(",", "."));
const parseSerials = (s: string) => [...new Set(s.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean))];

/** Goods receipt (purchase) / shipment (sales) for the open quantities of an order. */
export function FulfilDialog({ kind, orderId, lines, locations }: {
  kind: OrderKind;
  orderId: string;
  lines: OrderLine[];
  locations: { id: string; path: string }[];
}) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const openLines = lines.filter((l) => l.qty - l.done_qty > 0);
  const init = () =>
    Object.fromEntries(
      openLines.map((l) => [l.id, {
        qty: String(l.qty - l.done_qty), location: locations[0]?.id ?? "", lotId: "", lotNo: "", expiry: "", serials: "",
      }]),
    ) as Record<string, Row>;
  const [rows, setRows] = useState<Record<string, Row>>(init);
  const [carrier, setCarrier] = useState("");
  const [trackingNo, setTrackingNo] = useState("");
  const [note, setNote] = useState("");
  const idem = useMemo(() => crypto.randomUUID(), [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const upd = (id: string, patch: Partial<Row>) => setRows((r) => ({ ...r, [id]: { ...r[id], ...patch } }));

  const submit = () => {
    const payload: FulfilInput["lines"] = [];
    for (const l of openLines) {
      const r = rows[l.id];
      if (!r) continue;
      const serials = l.stockable && l.tracking === "serial" ? parseSerials(r.serials) : undefined;
      const qty = serials ? serials.length : num(r.qty);
      if (!qty) continue;
      if (!(qty > 0) || qty > l.qty - l.done_qty) { toast.error(t("orders.qtyExceeds", { sku: l.sku })); return; }
      if (l.stockable && l.tracking === "lot") {
        if (kind === "purchase" && !r.lotNo.trim()) { toast.error(t("stock.lotRequired", { sku: l.sku })); return; }
        if (kind === "sales" && !r.lotId) { toast.error(t("stock.lotRequired", { sku: l.sku })); return; }
      }
      payload.push({
        line_id: l.id, qty, location_id: r.location,
        lot_id: kind === "sales" ? r.lotId || undefined : undefined,
        lot_no: kind === "purchase" ? r.lotNo || undefined : undefined,
        expiry_date: kind === "purchase" ? r.expiry || undefined : undefined,
        serial_nos: serials,
      });
    }
    if (!payload.length) { toast.error(t("stock.noLines")); return; }
    startTransition(async () => {
      const res = await fulfilOrder({
        kind, order_id: orderId, idempotency_key: idem, note, carrier, tracking_no: trackingNo, lines: payload,
      });
      if (!res.ok) { toast.error(t(res.messageKey as never)); return; }
      toast.success(t(kind === "purchase" ? "orders.received" : "orders.shippedToast"));
      setOpen(false);
    });
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setRows(init()); }}>
      <DialogTrigger asChild>
        <Button size="sm" disabled={!openLines.length}>
          {kind === "purchase" ? <PackageCheck className="size-4" /> : <Send className="size-4" />}
          {t(kind === "purchase" ? "orders.receive" : "orders.ship")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="font-heading">{t(kind === "purchase" ? "orders.receiveTitle" : "orders.shipTitle")}</DialogTitle>
        </DialogHeader>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-2 font-medium">{t("orders.product")}</th>
                <th className="w-24 py-2 text-right font-medium">{t("orders.remaining")}</th>
                <th className="w-28 py-2 font-medium">{t("orders.qty")}</th>
                <th className="w-44 py-2 font-medium">{t("stock.location")}</th>
                <th className="py-2 font-medium">{t("orders.tracking")}</th>
              </tr>
            </thead>
            <tbody>
              {openLines.map((l) => (
                <FulfilRow key={l.id} kind={kind} line={l} row={rows[l.id]} locations={locations} onChange={(p) => upd(l.id, p)} />
              ))}
            </tbody>
          </table>
        </div>
        {kind === "sales" && (
          <div className="grid gap-2 sm:grid-cols-2">
            <Input placeholder={t("orders.carrier")} aria-label={t("orders.carrier")} maxLength={100} value={carrier} onChange={(e) => setCarrier(e.target.value)} />
            <Input placeholder={t("orders.trackingNo")} aria-label={t("orders.trackingNo")} maxLength={100} value={trackingNo} onChange={(e) => setTrackingNo(e.target.value)} />
          </div>
        )}
        <Textarea placeholder={t("stock.note")} aria-label={t("stock.note")} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
          <Button onClick={submit} disabled={pending}>{t(kind === "purchase" ? "orders.postReceipt" : "orders.postShipment")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FulfilRow({ kind, line, row, locations, onChange }: {
  kind: OrderKind; line: OrderLine; row: Row | undefined; locations: { id: string; path: string }[]; onChange: (p: Partial<Row>) => void;
}) {
  const t = useTranslations();
  const [lots, setLots] = useState<LotStock[]>([]);
  const needsLotPick = kind === "sales" && line.stockable && line.tracking === "lot";
  const location = row?.location ?? "";

  useEffect(() => {
    if (!needsLotPick || !location) return;
    let cancelled = false;
    listLotStock(line.variant_id, location).then((res) => {
      if (cancelled) return;
      setLots(res);
      // FEFO: preselect the lot that expires first.
      if (res[0]) onChange({ lotId: res[0].lot_id });
    });
    return () => { cancelled = true; };
  }, [needsLotPick, line.variant_id, location]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!row) return null;
  const remaining = line.qty - line.done_qty;
  return (
    <tr className="border-t align-top">
      <td className="py-1.5 pr-2">
        <div className="font-medium">{line.product_name}{line.variant_name ? ` · ${line.variant_name}` : ""}</div>
        <div className="text-xs text-muted-foreground">{line.sku}</div>
      </td>
      <td className="py-1.5 pr-2 pt-3 text-right tabular-nums">{formatQty(remaining, 4)} {line.uom_code}</td>
      <td className="py-1.5 pr-2">
        {line.stockable && line.tracking === "serial" ? (
          <span className="block pt-2 text-xs text-muted-foreground">{parseSerials(row.serials).length}</span>
        ) : (
          <Input className="h-8 text-right" inputMode="decimal" aria-label={t("orders.qty")} value={row.qty} onChange={(e) => onChange({ qty: e.target.value })} />
        )}
      </td>
      <td className="py-1.5 pr-2">
        {line.stockable ? (
          <Select value={row.location} onValueChange={(v) => onChange({ location: v, lotId: "" })}>
            <SelectTrigger className="h-8 w-full" aria-label={t("stock.location")}><SelectValue /></SelectTrigger>
            <SelectContent>
              {locations.map((l) => <SelectItem key={l.id} value={l.id}>{l.path}</SelectItem>)}
            </SelectContent>
          </Select>
        ) : (
          <span className="block pt-2 text-xs text-muted-foreground">{t("orders.noStock")}</span>
        )}
      </td>
      <td className="py-1.5">
        {line.stockable && line.tracking === "lot" && kind === "purchase" && (
          <div className="flex gap-2">
            <Input className="h-8" placeholder={t("stock.lotNo")} aria-label={t("stock.lotNo")} value={row.lotNo} onChange={(e) => onChange({ lotNo: e.target.value })} />
            {line.track_expiry && (
              <Input className="h-8 w-40" type="date" aria-label={t("stock.expiry")} value={row.expiry} onChange={(e) => onChange({ expiry: e.target.value })} />
            )}
          </div>
        )}
        {needsLotPick && (
          <Select value={row.lotId} onValueChange={(v) => onChange({ lotId: v })}>
            <SelectTrigger className="h-8 w-full" aria-label={t("stock.lot")}><SelectValue placeholder={t("stock.lot")} /></SelectTrigger>
            <SelectContent>
              {lots.map((l) => (
                <SelectItem key={l.lot_id} value={l.lot_id}>
                  {l.lot_no} · {formatQty(l.on_hand, 4)}{l.expiry_date ? ` · ${formatDate(l.expiry_date)}` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {line.stockable && line.tracking === "serial" && (
          <Textarea className="min-h-16" placeholder={t("orders.serialsPlaceholder")} aria-label={t("stock.serials")} value={row.serials} onChange={(e) => onChange({ serials: e.target.value })} />
        )}
      </td>
    </tr>
  );
}
