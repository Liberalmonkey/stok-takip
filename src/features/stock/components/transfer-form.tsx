"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Plus, Send, Save, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { VariantHit } from "@/features/catalog/product-actions";
import { formatDate, formatQty } from "@/lib/format";
import { createTransfer, listLotStock, type LotStock } from "../actions";
import type { WarehouseOption } from "../queries";
import type { TransferInput } from "../schemas";
import { VariantPicker } from "./variant-picker";

type Line = { key: string; variant: VariantHit | null; fromLoc: string; toLoc: string; qty: string; lotId: string; serials: string };

const parseSerials = (s: string) => [...new Set(s.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean))];

export function TransferForm({ orgSlug, orgId, warehouses, multiWarehouse }: {
  orgSlug: string; orgId: string; warehouses: WarehouseOption[]; multiWarehouse: boolean;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [fromWh, setFromWh] = useState(warehouses[0]?.id ?? "");
  const [toWh, setToWh] = useState(multiWarehouse ? (warehouses[1]?.id ?? warehouses[0]?.id ?? "") : (warehouses[0]?.id ?? ""));
  const from = warehouses.find((w) => w.id === fromWh);
  const to = warehouses.find((w) => w.id === toWh);
  const mk = (): Line => ({
    key: crypto.randomUUID(), variant: null, fromLoc: from?.locations[0]?.id ?? "",
    toLoc: (fromWh === toWh ? to?.locations[1] : to?.locations[0])?.id ?? to?.locations[0]?.id ?? "", qty: "", lotId: "", serials: "",
  });
  const [lines, setLines] = useState<Line[]>(() => [mk()]);
  const [note, setNote] = useState("");
  const idem = useMemo(() => crypto.randomUUID(), []);
  const upd = (key: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const submit = (dispatch: boolean) => {
    const payload: TransferInput["lines"] = [];
    for (const l of lines) {
      if (!l.variant) continue;
      const serials = l.variant.tracking === "serial" ? parseSerials(l.serials) : undefined;
      const qty = serials ? serials.length : Number(l.qty.replace(",", "."));
      if (!(qty > 0)) { toast.error(t("stock.lineQtyInvalid", { sku: l.variant.sku })); return; }
      if (l.variant.tracking === "lot" && !l.lotId) { toast.error(t("stock.lotRequired", { sku: l.variant.sku })); return; }
      if (l.fromLoc === l.toLoc) { toast.error(t("stock.sameLocation")); return; }
      payload.push({ variant_id: l.variant.variant_id, from_location_id: l.fromLoc, to_location_id: l.toLoc, qty, lot_id: l.lotId || undefined, serial_nos: serials });
    }
    if (!payload.length) { toast.error(t("stock.noLines")); return; }
    startTransition(async () => {
      const res = await createTransfer({
        org_id: orgId, from_warehouse_id: fromWh, to_warehouse_id: toWh, note: note || undefined,
        idempotency_key: idem, dispatch, lines: payload,
      });
      if (!res.ok) { toast.error(t(res.messageKey as never)); return; }
      toast.success(t(dispatch ? "stock.dispatched" : "stock.draftSaved"));
      router.push(`/${orgSlug}/stock/transfers/${res.data!.id}`);
    });
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="pt-2">
          <FieldGroup className="grid gap-4 md:grid-cols-[1fr_auto_1fr_1fr] md:items-end">
            <Field>
              <FieldLabel htmlFor="tr-from">{t("stock.fromWarehouse")}</FieldLabel>
              <Select value={fromWh} onValueChange={(v) => { setFromWh(v); setLines([]); setTimeout(() => setLines([mk()]), 0); }}>
                <SelectTrigger id="tr-from" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{warehouses.map((w) => <SelectItem key={w.id} value={w.id}>{w.code} — {w.name}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <ArrowRight className="mb-2 hidden size-4 text-muted-foreground md:block" />
            <Field>
              <FieldLabel htmlFor="tr-to">{t("stock.toWarehouse")}</FieldLabel>
              <Select value={toWh} onValueChange={(v) => { setToWh(v); setLines([]); setTimeout(() => setLines([mk()]), 0); }}>
                <SelectTrigger id="tr-to" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{warehouses.map((w) => <SelectItem key={w.id} value={w.id}>{w.code} — {w.name}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="tr-note">{t("stock.note")}</FieldLabel>
              <Textarea id="tr-note" rows={1} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
            </Field>
          </FieldGroup>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">{t("stock.lines")}</CardTitle>
          <Button size="sm" variant="outline" onClick={() => setLines((ls) => [...ls, mk()])}><Plus className="size-4" />{t("stock.addLine")}</Button>
        </CardHeader>
        <CardContent className="space-y-2">
          {lines.map((l, i) => (
            <TransferLine key={l.key} orgId={orgId} line={l} from={from} to={to} upd={upd}
              onRemove={lines.length > 1 ? () => setLines((ls) => ls.filter((x) => x.key !== l.key)) : undefined}
              onPicked={() => { if (i === lines.length - 1) setLines((ls) => [...ls, mk()]); }} />
          ))}
        </CardContent>
      </Card>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => router.back()}>{t("common.cancel")}</Button>
        <Button variant="outline" disabled={pending} onClick={() => submit(false)}><Save className="size-4" />{t("stock.saveDraft")}</Button>
        <Button disabled={pending} onClick={() => submit(true)}><Send className="size-4" />{t("stock.dispatch")}</Button>
      </div>
    </div>
  );
}

function TransferLine({ orgId, line, from, to, upd, onRemove, onPicked }: {
  orgId: string; line: Line; from?: WarehouseOption; to?: WarehouseOption;
  upd: (key: string, patch: Partial<Line>) => void; onRemove?: () => void; onPicked: () => void;
}) {
  const t = useTranslations();
  const [lots, setLots] = useState<LotStock[]>([]);
  const qtyRef = useRef<HTMLInputElement>(null);
  const v = line.variant;
  const pickLots = async (variantId: string, loc: string) => {
    const res = await listLotStock(variantId, loc);
    setLots(res);
    if (res[0]) upd(line.key, { lotId: res[0].lot_id });
  };
  return (
    <div className="grid grid-cols-12 items-start gap-2 border-b pb-2 last:border-0">
      <div className="col-span-12 md:col-span-4">
        <VariantPicker orgId={orgId} value={v} onChange={(hit) => {
          upd(line.key, { variant: hit, lotId: "", serials: "" });
          if (hit.tracking === "lot") void pickLots(hit.variant_id, line.fromLoc);
          onPicked();
          setTimeout(() => qtyRef.current?.focus(), 50);
        }} />
      </div>
      <div className="col-span-6 md:col-span-2">
        <Select value={line.fromLoc} onValueChange={(loc) => { upd(line.key, { fromLoc: loc, lotId: "" }); if (v?.tracking === "lot") void pickLots(v.variant_id, loc); }}>
          <SelectTrigger className="h-8 w-full" aria-label={t("stock.fromLocation")}><SelectValue /></SelectTrigger>
          <SelectContent>{from?.locations.map((l) => <SelectItem key={l.id} value={l.id}>{l.path}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="col-span-6 md:col-span-2">
        <Select value={line.toLoc} onValueChange={(loc) => upd(line.key, { toLoc: loc })}>
          <SelectTrigger className="h-8 w-full" aria-label={t("stock.toLocation")}><SelectValue /></SelectTrigger>
          <SelectContent>{to?.locations.map((l) => <SelectItem key={l.id} value={l.id}>{l.path}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="col-span-4 md:col-span-1">
        {v?.tracking === "serial"
          ? <div className="flex h-8 items-center justify-end text-sm tabular-nums">{parseSerials(line.serials).length}</div>
          : <Input className="h-8 text-right" inputMode="decimal" ref={qtyRef} placeholder={t("stock.qty")} aria-label={t("stock.qty")} value={line.qty} onChange={(e) => upd(line.key, { qty: e.target.value })} />}
      </div>
      <div className="col-span-7 md:col-span-2">
        {v?.tracking === "lot" && (
          <Select value={line.lotId} onValueChange={(id) => upd(line.key, { lotId: id })}>
            <SelectTrigger className="h-8 w-full" aria-label={t("stock.lot")}><SelectValue placeholder={t("stock.noLotStock")} /></SelectTrigger>
            <SelectContent>{lots.map((l) => <SelectItem key={l.lot_id} value={l.lot_id}>{l.lot_no} · {formatQty(l.on_hand, 4)}{l.expiry_date ? ` · ${formatDate(l.expiry_date)}` : ""}</SelectItem>)}</SelectContent>
          </Select>
        )}
        {v?.tracking === "serial" && (
          <Textarea rows={2} className="text-xs font-mono" placeholder={t("stock.serialsHint")} aria-label={t("stock.serials")} value={line.serials} onChange={(e) => upd(line.key, { serials: e.target.value })} />
        )}
      </div>
      <div className="col-span-1 flex justify-end">
        {onRemove && <Button variant="ghost" size="icon" className="size-8" aria-label={t("common.remove")} onClick={onRemove}><Trash2 className="size-4" /></Button>}
      </div>
    </div>
  );
}
