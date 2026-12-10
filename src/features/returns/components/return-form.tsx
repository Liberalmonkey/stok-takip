"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, Undo2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { VariantHit } from "@/features/catalog/product-actions";
import type { PartnerOption } from "@/features/partners/actions";
import { listLotStock, type LotStock } from "@/features/stock/actions";
import { VariantPicker } from "@/features/stock/components/variant-picker";
import type { WarehouseOption } from "@/features/stock/queries";
import { formatQty } from "@/lib/format";
import {
  listReturnableLines, listReturnableOrders, postReturn, type ReturnableLine, type ReturnableOrder, type ReturnInput,
} from "../actions";

type Direction = "customer" | "supplier";
type Line = {
  key: string;
  source: ReturnableLine | null; // order-based line
  variant: VariantHit | null; // free line
  qty: string;
  location: string;
  disposition: "restock" | "scrap";
  lotId: string;
  lotNo: string;
  expiry: string;
  serials: string;
};
const num = (s: string) => Number(String(s).replace(",", "."));
const parseSerials = (s: string) => [...new Set(s.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean))];
const NO_ORDER = "__none__";

export function ReturnForm({ orgSlug, orgId, customers, suppliers, warehouses, allowCustomer, allowSupplier }: {
  orgSlug: string;
  orgId: string;
  customers: PartnerOption[];
  suppliers: PartnerOption[];
  warehouses: WarehouseOption[];
  allowCustomer: boolean;
  allowSupplier: boolean;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [direction, setDirection] = useState<Direction>(allowCustomer ? "customer" : "supplier");
  const [partnerId, setPartnerId] = useState("");
  const [orders, setOrders] = useState<ReturnableOrder[]>([]);
  const [orderId, setOrderId] = useState(NO_ORDER);
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id ?? "");
  const [reason, setReason] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const idem = useMemo(() => crypto.randomUUID(), []);
  const wh = warehouses.find((w) => w.id === warehouseId);
  const partners = direction === "customer" ? customers : suppliers;
  const mk = (source: ReturnableLine | null = null): Line => ({
    key: crypto.randomUUID(), source, variant: null, qty: source ? String(source.returnable) : "1",
    location: wh?.locations[0]?.id ?? "", disposition: "restock", lotId: "", lotNo: "", expiry: "", serials: "",
  });
  const upd = (key: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const selectPartner = (dir: Direction, id: string) => {
    setDirection(dir);
    setPartnerId(id);
    setOrders([]);
    setOrderId(NO_ORDER);
    setLines([]);
    if (id) listReturnableOrders(dir, id).then(setOrders);
  };

  const pickOrder = async (id: string) => {
    setOrderId(id);
    if (id === NO_ORDER) { setLines([mk()]); return; }
    const o = orders.find((x) => x.id === id);
    const whId = o?.warehouse_id ?? warehouseId;
    if (o) setWarehouseId(whId);
    const src = await listReturnableLines(direction, id);
    const loc = warehouses.find((w) => w.id === whId)?.locations[0]?.id ?? "";
    setLines(src.map((s) => ({ ...mk(s), location: loc, qty: "0" })));
  };

  const submit = () => {
    const payload: ReturnInput["lines"] = [];
    for (const l of lines) {
      const variantId = l.source?.variant_id ?? l.variant?.variant_id;
      if (!variantId) continue;
      const tracking = l.source?.tracking ?? l.variant?.tracking ?? "none";
      const serials = tracking === "serial" ? parseSerials(l.serials) : undefined;
      const qty = serials ? serials.length : num(l.qty);
      if (!qty) continue;
      const sku = l.source?.sku ?? l.variant?.sku ?? "";
      if (!(qty > 0) || (l.source && qty > l.source.returnable)) { toast.error(t("orders.qtyExceeds", { sku })); return; }
      const inbound = direction === "customer" && l.disposition === "restock";
      if (tracking === "lot" && (inbound ? !l.lotNo.trim() : direction === "supplier" && !l.lotId)) {
        toast.error(t("stock.lotRequired", { sku })); return;
      }
      payload.push({
        variant_id: variantId, location_id: l.location, qty, disposition: direction === "customer" ? l.disposition : "restock",
        order_line_id: l.source?.order_line_id, serial_nos: serials,
        lot_no: inbound ? l.lotNo || undefined : undefined,
        expiry_date: inbound ? l.expiry || undefined : undefined,
        lot_id: direction === "supplier" ? l.lotId || undefined : undefined,
      });
    }
    if (!partnerId) { toast.error(t(direction === "customer" ? "orders.customerRequired" : "orders.supplierRequired")); return; }
    if (!payload.length) { toast.error(t("stock.noLines")); return; }
    startTransition(async () => {
      const res = await postReturn({
        org_id: orgId, direction, partner_id: partnerId, warehouse_id: warehouseId,
        order_id: orderId === NO_ORDER ? undefined : orderId, reason, idempotency_key: idem, lines: payload,
      });
      if (!res.ok) { toast.error(t(res.messageKey as never)); return; }
      toast.success(t("returns.posted"));
      router.push(`/${orgSlug}/returns`);
    });
  };

  return (
    <div className="space-y-4">
      {allowCustomer && allowSupplier && (
        <Tabs value={direction} onValueChange={(v) => selectPartner(v as Direction, "")}>
          <TabsList>
            <TabsTrigger value="customer">{t("returnDirection.customer")}</TabsTrigger>
            <TabsTrigger value="supplier">{t("returnDirection.supplier")}</TabsTrigger>
          </TabsList>
        </Tabs>
      )}
      <Card>
        <CardContent className="pt-4">
          <FieldGroup className="grid gap-4 md:grid-cols-3">
            <Field>
              <FieldLabel htmlFor="rf-partner">{t(direction === "customer" ? "orders.customer" : "orders.supplier")}</FieldLabel>
              <Select value={partnerId} onValueChange={(v) => selectPartner(direction, v)}>
                <SelectTrigger id="rf-partner" className="w-full"><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent>{partners.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="rf-order">{t("returns.sourceOrder")}</FieldLabel>
              <Select value={orderId} onValueChange={pickOrder} disabled={!partnerId}>
                <SelectTrigger id="rf-order" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_ORDER}>{t("returns.noOrder")}</SelectItem>
                  {orders.map((o) => <SelectItem key={o.id} value={o.id}>{o.number}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="rf-wh">{t("fields.warehouse")}</FieldLabel>
              <Select value={warehouseId} onValueChange={(v) => { setWarehouseId(v); const loc = warehouses.find((w) => w.id === v)?.locations[0]?.id ?? ""; setLines((ls) => ls.map((l) => ({ ...l, location: loc, lotId: "" }))); }}>
                <SelectTrigger id="rf-wh" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{warehouses.map((w) => <SelectItem key={w.id} value={w.id}>{w.code} · {w.name}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
          </FieldGroup>
        </CardContent>
      </Card>

      {partnerId && (
        <Card>
          <CardContent className="overflow-x-auto pt-4">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="py-2 font-medium">{t("orders.product")}</th>
                  <th className="w-24 py-2 font-medium">{t("orders.qty")}</th>
                  <th className="w-44 py-2 font-medium">{t("stock.location")}</th>
                  {direction === "customer" && <th className="w-36 py-2 font-medium">{t("returns.disposition")}</th>}
                  <th className="py-2 font-medium">{t("orders.tracking")}</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => (
                  <ReturnLineRow
                    key={l.key} orgId={orgId} direction={direction} line={l} locations={wh?.locations ?? []}
                    onChange={(p) => upd(l.key, p)}
                    onRemove={l.source ? undefined : () => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                  />
                ))}
                {lines.length === 0 && (
                  <tr><td colSpan={6} className="py-6 text-center text-muted-foreground">{t("returns.pickOrderHint")}</td></tr>
                )}
              </tbody>
            </table>
            {orderId === NO_ORDER && (
              <Button size="sm" variant="outline" className="mt-3" onClick={() => setLines((ls) => [...ls, mk()])}>
                <Plus className="size-4" />{t("orders.addLine")}
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="space-y-2 pt-4">
          <FieldLabel htmlFor="rf-reason">{t("returns.reason")}</FieldLabel>
          <Textarea id="rf-reason" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => router.back()}>{t("common.cancel")}</Button>
        <Button onClick={submit} disabled={pending}><Undo2 className="size-4" />{t("returns.post")}</Button>
      </div>
    </div>
  );
}

function ReturnLineRow({ orgId, direction, line, locations, onChange, onRemove }: {
  orgId: string; direction: Direction; line: Line; locations: { id: string; path: string }[];
  onChange: (p: Partial<Line>) => void; onRemove?: () => void;
}) {
  const t = useTranslations();
  const [lots, setLots] = useState<LotStock[]>([]);
  const variantId = line.source?.variant_id ?? line.variant?.variant_id ?? "";
  const tracking = line.source?.tracking ?? line.variant?.tracking ?? "none";
  const trackExpiry = line.source?.track_expiry ?? line.variant?.track_expiry ?? false;
  const pickLot = direction === "supplier" && tracking === "lot";
  const enterLot = direction === "customer" && line.disposition === "restock" && tracking === "lot";

  useEffect(() => {
    if (!pickLot || !variantId || !line.location) return;
    let cancelled = false;
    listLotStock(variantId, line.location).then((res) => {
      if (cancelled) return;
      setLots(res);
      if (res[0]) onChange({ lotId: res[0].lot_id });
    });
    return () => { cancelled = true; };
  }, [pickLot, variantId, line.location]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <tr className="border-t align-top">
      <td className="py-1.5 pr-2">
        {line.source ? (
          <>
            <div className="font-medium">{line.source.label}</div>
            <div className="text-xs text-muted-foreground">{line.source.sku} · {t("returns.returnable")}: {formatQty(line.source.returnable, 4)}</div>
          </>
        ) : (
          <VariantPicker orgId={orgId} value={line.variant} className="w-full" onChange={(v) => onChange({ variant: v })} />
        )}
      </td>
      <td className="py-1.5 pr-2">
        {tracking === "serial" ? (
          <span className="block pt-2 text-xs text-muted-foreground">{parseSerials(line.serials).length}</span>
        ) : (
          <Input className="h-8 text-right" inputMode="decimal" aria-label={t("orders.qty")} value={line.qty} onChange={(e) => onChange({ qty: e.target.value })} />
        )}
      </td>
      <td className="py-1.5 pr-2">
        <Select value={line.location} onValueChange={(v) => onChange({ location: v, lotId: "" })}>
          <SelectTrigger className="h-8 w-full" aria-label={t("stock.location")}><SelectValue /></SelectTrigger>
          <SelectContent>{locations.map((l) => <SelectItem key={l.id} value={l.id}>{l.path}</SelectItem>)}</SelectContent>
        </Select>
      </td>
      {direction === "customer" && (
        <td className="py-1.5 pr-2">
          <Select value={line.disposition} onValueChange={(v) => onChange({ disposition: v as Line["disposition"] })}>
            <SelectTrigger className="h-8 w-full" aria-label={t("returns.disposition")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="restock">{t("returnDisposition.restock")}</SelectItem>
              <SelectItem value="scrap">{t("returnDisposition.scrap")}</SelectItem>
            </SelectContent>
          </Select>
        </td>
      )}
      <td className="py-1.5 pr-2">
        {enterLot && (
          <div className="flex gap-2">
            <Input className="h-8" placeholder={t("stock.lotNo")} aria-label={t("stock.lotNo")} value={line.lotNo} onChange={(e) => onChange({ lotNo: e.target.value })} />
            {trackExpiry && <Input className="h-8 w-40" type="date" aria-label={t("stock.expiry")} value={line.expiry} onChange={(e) => onChange({ expiry: e.target.value })} />}
          </div>
        )}
        {pickLot && (
          <Select value={line.lotId} onValueChange={(v) => onChange({ lotId: v })}>
            <SelectTrigger className="h-8 w-full" aria-label={t("stock.lot")}><SelectValue placeholder={t("stock.lot")} /></SelectTrigger>
            <SelectContent>{lots.map((l) => <SelectItem key={l.lot_id} value={l.lot_id}>{l.lot_no} · {formatQty(l.on_hand, 4)}</SelectItem>)}</SelectContent>
          </Select>
        )}
        {tracking === "serial" && (
          <Textarea className="min-h-16" placeholder={t("orders.serialsPlaceholder")} aria-label={t("stock.serials")} value={line.serials} onChange={(e) => onChange({ serials: e.target.value })} />
        )}
      </td>
      <td className="py-1.5">
        {onRemove && (
          <Button size="icon" variant="ghost" className="size-8" aria-label={t("common.remove")} onClick={onRemove}><Trash2 className="size-4" /></Button>
        )}
      </td>
    </tr>
  );
}
