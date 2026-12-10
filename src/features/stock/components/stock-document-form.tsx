"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Save, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { VariantHit } from "@/features/catalog/product-actions";
import { formatDate, formatQty } from "@/lib/format";
import { listLotStock, postStockDocument, type LotStock } from "../actions";
import type { WarehouseOption } from "../queries";
import { ADJUST_REASONS, DOC_KINDS, type StockDocumentInput } from "../schemas";
import { VariantPicker } from "./variant-picker";

type Kind = (typeof DOC_KINDS)[number];
type Line = {
  key: string;
  variant: VariantHit | null;
  locationId: string;
  qty: string;
  unitCost: string;
  lotNo: string;
  lotId: string;
  expiry: string;
  serials: string;
};

const newLine = (locationId: string): Line => ({
  key: crypto.randomUUID(), variant: null, locationId, qty: "", unitCost: "", lotNo: "", lotId: "", expiry: "", serials: "",
});

const parseSerials = (s: string) => [...new Set(s.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean))];

export function StockDocumentForm({ orgSlug, orgId, warehouses, initialKind }: {
  orgSlug: string; orgId: string; warehouses: WarehouseOption[]; initialKind: Kind;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [kind, setKind] = useState<Kind>(initialKind);
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id ?? "");
  const wh = warehouses.find((w) => w.id === warehouseId);
  const defaultLoc = wh?.locations[0]?.id ?? "";
  const [reason, setReason] = useState("correction");
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<Line[]>(() => [newLine(defaultLoc)]);
  const idem = useMemo(() => crypto.randomUUID(), []);
  const inbound = kind === "receipt" || kind === "opening";

  const update = useCallback((key: string, patch: Partial<Line>) => {
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }, []);

  const changeWarehouse = (id: string) => {
    setWarehouseId(id);
    const loc = warehouses.find((w) => w.id === id)?.locations[0]?.id ?? "";
    setLines((ls) => ls.map((l) => ({ ...l, locationId: loc, lotId: "" })));
  };

  const submit = () => {
    const payloadLines: StockDocumentInput["lines"] = [];
    for (const l of lines) {
      if (!l.variant) continue;
      const serials = l.variant.tracking === "serial" ? parseSerials(l.serials) : undefined;
      const qty = serials ? serials.length * (kind === "adjustment" && Number(l.qty) < 0 ? -1 : 1) : Number(l.qty.replace(",", "."));
      if (!Number.isFinite(qty) || qty === 0 || (kind !== "adjustment" && qty < 0)) {
        toast.error(t("stock.lineQtyInvalid", { sku: l.variant.sku }));
        return;
      }
      const outbound = kind === "issue" || (kind === "adjustment" && qty < 0);
      if (l.variant.tracking === "lot" && (outbound ? !l.lotId : !l.lotNo.trim() && !l.lotId)) {
        toast.error(t("stock.lotRequired", { sku: l.variant.sku }));
        return;
      }
      payloadLines.push({
        variant_id: l.variant.variant_id,
        location_id: l.locationId,
        qty,
        unit_cost: inbound && l.unitCost !== "" ? Number(l.unitCost.replace(",", ".")) : undefined,
        lot_id: l.lotId || undefined,
        lot_no: !l.lotId && l.lotNo.trim() ? l.lotNo.trim() : undefined,
        expiry_date: !l.lotId && l.expiry ? l.expiry : undefined,
        serial_nos: serials,
      });
    }
    if (!payloadLines.length) {
      toast.error(t("stock.noLines"));
      return;
    }
    startTransition(async () => {
      const res = await postStockDocument({
        org_id: orgId, warehouse_id: warehouseId, kind,
        reason_code: kind === "adjustment" ? reason : undefined,
        note: note || undefined, idempotency_key: idem, lines: payloadLines,
      });
      if (!res.ok) {
        toast.error(t(res.messageKey as never));
        return;
      }
      toast.success(t("stock.posted"));
      router.push(`/${orgSlug}/stock/adjustments/${res.data!.id}`);
    });
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-4 pt-2">
          <Tabs value={kind} onValueChange={(v) => setKind(v as Kind)}>
            <TabsList>
              {DOC_KINDS.map((k) => <TabsTrigger key={k} value={k}>{t(`docKind.${k}`)}</TabsTrigger>)}
            </TabsList>
          </Tabs>
          <FieldGroup className="grid gap-4 md:grid-cols-3">
            <Field>
              <FieldLabel htmlFor="doc-wh">{t("fields.warehouse")}</FieldLabel>
              <Select value={warehouseId} onValueChange={changeWarehouse}>
                <SelectTrigger id="doc-wh" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{warehouses.map((w) => <SelectItem key={w.id} value={w.id}>{w.code} — {w.name}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            {kind === "adjustment" && (
              <Field>
                <FieldLabel htmlFor="doc-reason">{t("stock.reason")}</FieldLabel>
                <Select value={reason} onValueChange={setReason}>
                  <SelectTrigger id="doc-reason" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>{ADJUST_REASONS.map((r) => <SelectItem key={r} value={r}>{t(`adjustReason.${r}`)}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
            )}
            <Field className={kind === "adjustment" ? "" : "md:col-span-2"}>
              <FieldLabel htmlFor="doc-note">{t("stock.note")}</FieldLabel>
              <Textarea id="doc-note" rows={1} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
            </Field>
          </FieldGroup>
          {kind === "adjustment" && <p className="text-xs text-muted-foreground">{t("stock.adjustHint")}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">{t("stock.lines")} <Badge variant="secondary" className="ml-1">{lines.filter((l) => l.variant).length}</Badge></CardTitle>
          <Button type="button" size="sm" variant="outline" onClick={() => setLines((ls) => [...ls, newLine(defaultLoc)])}>
            <Plus className="size-4" />{t("stock.addLine")}
          </Button>
        </CardHeader>
        <CardContent className="space-y-2">
          {lines.map((l, i) => (
            <DocLine
              key={l.key}
              orgId={orgId}
              line={l}
             
              kind={kind}
              locations={wh?.locations ?? []}
              update={update}
              onRemove={lines.length > 1 ? () => setLines((ls) => ls.filter((x) => x.key !== l.key)) : undefined}
              onPicked={() => {
                if (i === lines.length - 1) setLines((ls) => [...ls, newLine(l.locationId || defaultLoc)]);
              }}
            />
          ))}
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => router.back()}>{t("common.cancel")}</Button>
        <Button onClick={submit} disabled={pending}><Save className="size-4" />{t("stock.post")}</Button>
      </div>
    </div>
  );
}

function DocLine({ orgId, line, kind, locations, update, onRemove, onPicked }: {
  orgId: string; line: Line; kind: Kind; locations: WarehouseOption["locations"];
  update: (key: string, patch: Partial<Line>) => void; onRemove?: () => void; onPicked: () => void;
}) {
  const t = useTranslations();
  const [lots, setLots] = useState<LotStock[]>([]);
  const qtyRef = useRef<HTMLInputElement>(null);
  const v = line.variant;
  const qtyNum = Number(line.qty.replace(",", "."));
  const inbound = kind === "receipt" || kind === "opening" || (kind === "adjustment" && qtyNum > 0);
  const needsLotSelect = v?.tracking === "lot" && !inbound;

  useEffect(() => {
    if (!needsLotSelect || !v || !line.locationId) return;
    let cancelled = false;
    void listLotStock(v.variant_id, line.locationId).then((res) => {
      if (cancelled) return;
      setLots(res);
      // FEFO: preselect the earliest-expiring lot.
      if (res[0] && !res.some((x) => x.lot_id === line.lotId)) update(line.key, { lotId: res[0].lot_id });
    });
    return () => {
      cancelled = true;
    };
  }, [needsLotSelect, v, line.locationId, line.key, line.lotId, update]);

  return (
    <div className="grid grid-cols-12 items-start gap-2 border-b pb-2 last:border-0">
      <div className="col-span-12 md:col-span-4">
        <VariantPicker
          orgId={orgId}
          value={v}
         
          onChange={(hit) => {
            update(line.key, { variant: hit, lotId: "", lotNo: "", serials: "" });
            onPicked();
          setTimeout(() => qtyRef.current?.focus(), 50);
          }}
        />
      </div>
      <div className="col-span-6 md:col-span-2">
        <Select value={line.locationId} onValueChange={(loc) => update(line.key, { locationId: loc, lotId: "" })}>
          <SelectTrigger className="h-8 w-full" aria-label={t("stock.location")}><SelectValue /></SelectTrigger>
          <SelectContent>{locations.map((l) => <SelectItem key={l.id} value={l.id}>{l.path}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="col-span-3 md:col-span-1">
        {v?.tracking === "serial" ? (
          kind === "adjustment" ? (
            <Select value={qtyNum < 0 ? "-1" : "1"} onValueChange={(d) => update(line.key, { qty: d })}>
              <SelectTrigger className="h-8 w-full" aria-label={t("stock.direction")}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="1">+ {parseSerials(line.serials).length}</SelectItem>
                <SelectItem value="-1">− {parseSerials(line.serials).length}</SelectItem>
              </SelectContent>
            </Select>
          ) : (
            <div className="flex h-8 items-center justify-end text-sm tabular-nums">{parseSerials(line.serials).length}</div>
          )
        ) : (
          <Input className="h-8 text-right" inputMode="decimal" ref={qtyRef} placeholder={t("stock.qty")} aria-label={t("stock.qty")}
            value={line.qty} onChange={(e) => update(line.key, { qty: e.target.value })} />
        )}
      </div>
      <div className="col-span-3 md:col-span-1 flex h-8 items-center text-xs text-muted-foreground">{v?.uom_code}</div>
      <div className="col-span-12 md:col-span-3 space-y-1">
        {(kind === "receipt" || kind === "opening") && (
          <Input className="h-8 text-right" inputMode="decimal" placeholder={t("stock.unitCost")} aria-label={t("stock.unitCost")}
            value={line.unitCost} onChange={(e) => update(line.key, { unitCost: e.target.value })} />
        )}
        {v?.tracking === "lot" && inbound && (
          <div className="flex gap-1">
            <Input className="h-8" placeholder={t("stock.lotNo")} aria-label={t("stock.lotNo")} value={line.lotNo}
              onChange={(e) => update(line.key, { lotNo: e.target.value, lotId: "" })} />
            {v.track_expiry && (
              <Input className="h-8 w-36" type="date" aria-label={t("stock.expiry")} value={line.expiry}
                onChange={(e) => update(line.key, { expiry: e.target.value })} />
            )}
          </div>
        )}
        {needsLotSelect && (
          <Select value={line.lotId} onValueChange={(id) => update(line.key, { lotId: id })}>
            <SelectTrigger className="h-8 w-full" aria-label={t("stock.lot")}><SelectValue placeholder={lots.length ? t("stock.lot") : t("stock.noLotStock")} /></SelectTrigger>
            <SelectContent>
              {lots.map((l) => (
                <SelectItem key={l.lot_id} value={l.lot_id}>
                  {l.lot_no} · {formatQty(l.on_hand, 4)}{l.expiry_date ? ` · ${formatDate(l.expiry_date)}` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {v?.tracking === "serial" && (
          <Textarea rows={2} className="text-xs font-mono" placeholder={t("stock.serialsHint")} aria-label={t("stock.serials")}
            value={line.serials} onChange={(e) => update(line.key, { serials: e.target.value })} />
        )}
      </div>
      <div className="col-span-12 md:col-span-1 flex justify-end">
        {onRemove && (
          <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={t("common.remove")} onClick={onRemove}>
            <Trash2 className="size-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
