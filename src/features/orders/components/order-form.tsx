"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Save, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { VariantHit } from "@/features/catalog/product-actions";
import type { PartnerOption } from "@/features/partners/actions";
import { VariantPicker } from "@/features/stock/components/variant-picker";
import { formatMoney } from "@/lib/format";
import { saveOrder } from "../actions";
import type { OrderInput, OrderKind } from "../schemas";
import { lineAmounts } from "../totals";

export type OrderFormLine = {
  key: string;
  variant: VariantHit | null;
  description: string;
  qty: string;
  unit_price: string;
  discount_pct: string;
  tax_rate: string;
};

export type OrderFormInitial = {
  id: string;
  partner_id: string;
  warehouse_id: string;
  currency: string;
  exchange_rate: number;
  order_date: string;
  due_date: string | null;
  reference: string | null;
  notes: string | null;
  lines: OrderFormLine[];
};

const num = (s: string) => Number(String(s).replace(",", "."));

export function OrderForm({ kind, orgSlug, orgId, partners, warehouses, baseCurrency, defaultTax, today, initial }: {
  kind: OrderKind;
  orgSlug: string;
  orgId: string;
  partners: PartnerOption[];
  warehouses: { id: string; code: string; name: string }[];
  baseCurrency: string;
  defaultTax: number;
  today: string;
  initial?: OrderFormInitial;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [partnerId, setPartnerId] = useState(initial?.partner_id ?? "");
  const [warehouseId, setWarehouseId] = useState(initial?.warehouse_id ?? warehouses[0]?.id ?? "");
  const [currency, setCurrency] = useState(initial?.currency ?? baseCurrency);
  const [rate, setRate] = useState(String(initial?.exchange_rate ?? 1));
  const [orderDate, setOrderDate] = useState(initial?.order_date ?? today);
  const [dueDate, setDueDate] = useState(initial?.due_date ?? "");
  const [reference, setReference] = useState(initial?.reference ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const mk = (): OrderFormLine => ({
    key: crypto.randomUUID(), variant: null, description: "", qty: "1", unit_price: "0", discount_pct: "0", tax_rate: String(defaultTax),
  });
  const [lines, setLines] = useState<OrderFormLine[]>(() => initial?.lines.length ? initial.lines : [mk()]);
  const upd = (key: string, patch: Partial<OrderFormLine>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const totals = lines.reduce(
    (acc, l) => {
      const a = lineAmounts(num(l.qty), num(l.unit_price), num(l.discount_pct), num(l.tax_rate));
      return { net: acc.net + a.net, tax: acc.tax + a.tax };
    },
    { net: 0, tax: 0 },
  );

  const onPartner = (id: string) => {
    setPartnerId(id);
    const p = partners.find((x) => x.id === id);
    if (p && !initial) setCurrency(p.currency);
  };

  const submit = () => {
    if (!partnerId) { toast.error(t(kind === "purchase" ? "orders.supplierRequired" : "orders.customerRequired")); return; }
    const payload: OrderInput["lines"] = [];
    for (const l of lines) {
      if (!l.variant) continue;
      if (!(num(l.qty) > 0)) { toast.error(t("stock.lineQtyInvalid", { sku: l.variant.sku })); return; }
      payload.push({
        variant_id: l.variant.variant_id, description: l.description || undefined, qty: num(l.qty),
        unit_price: num(l.unit_price) || 0, discount_pct: num(l.discount_pct) || 0, tax_rate: num(l.tax_rate) || 0,
      });
    }
    if (!payload.length) { toast.error(t("stock.noLines")); return; }
    startTransition(async () => {
      const res = await saveOrder({
        kind, id: initial?.id, org_id: orgId, partner_id: partnerId, warehouse_id: warehouseId, currency,
        exchange_rate: num(rate) || 1, order_date: orderDate, due_date: dueDate, reference, notes, lines: payload,
      });
      if (!res.ok) { toast.error(t(res.messageKey as never)); return; }
      toast.success(t("common.saved"));
      const base = kind === "purchase" ? "purchase-orders" : "sales-orders";
      if (initial) router.refresh();
      else router.push(`/${orgSlug}/${base}/${res.data!.id}`);
    });
  };

  return (
    <div
      className="space-y-4"
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "s") { e.preventDefault(); submit(); }
      }}
    >
      <Card>
        <CardContent className="pt-4">
          <FieldGroup className="grid gap-4 md:grid-cols-3">
            <Field>
              <FieldLabel htmlFor="of-partner">{t(kind === "purchase" ? "orders.supplier" : "orders.customer")}</FieldLabel>
              <Select value={partnerId} onValueChange={onPartner}>
                <SelectTrigger id="of-partner" className="w-full"><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent>
                  {partners.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="of-wh">{t("fields.warehouse")}</FieldLabel>
              <Select value={warehouseId} onValueChange={setWarehouseId}>
                <SelectTrigger id="of-wh" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {warehouses.map((w) => <SelectItem key={w.id} value={w.id}>{w.code} · {w.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field>
                <FieldLabel htmlFor="of-cur">{t("partners.currency")}</FieldLabel>
                <Input id="of-cur" maxLength={3} value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} />
              </Field>
              <Field>
                <FieldLabel htmlFor="of-rate">{t("orders.exchangeRate")}</FieldLabel>
                <Input id="of-rate" inputMode="decimal" value={rate} disabled={currency === baseCurrency} onChange={(e) => setRate(e.target.value)} />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="of-date">{t("orders.orderDate")}</FieldLabel>
              <Input id="of-date" type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="of-due">{t(kind === "purchase" ? "orders.expectedDate" : "orders.deliveryDate")}</FieldLabel>
              <Input id="of-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="of-ref">{t(kind === "purchase" ? "orders.supplierRef" : "orders.customerRef")}</FieldLabel>
              <Input id="of-ref" maxLength={64} value={reference} onChange={(e) => setReference(e.target.value)} />
            </Field>
          </FieldGroup>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="text-base">{t("orders.lines")}</CardTitle>
          <Button size="sm" variant="outline" onClick={() => setLines((ls) => [...ls, mk()])}>
            <Plus className="size-4" />{t("orders.addLine")}
          </Button>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-2 font-medium">{t("orders.product")}</th>
                <th className="w-24 py-2 text-right font-medium">{t("orders.qty")}</th>
                <th className="w-32 py-2 text-right font-medium">{t("orders.unitPrice")}</th>
                <th className="w-20 py-2 text-right font-medium">{t("orders.discount")}</th>
                <th className="w-20 py-2 text-right font-medium">{t("orders.vat")}</th>
                <th className="w-32 py-2 text-right font-medium">{t("orders.lineTotal")}</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <OrderLineRow
                  key={l.key}
                  kind={kind}
                  orgId={orgId}
                  line={l}
                  currency={currency}
                  defaultTax={defaultTax}
                  onChange={(patch) => upd(l.key, patch)}
                  onRemove={() => setLines((ls) => (ls.length > 1 ? ls.filter((x) => x.key !== l.key) : [mk()]))}
                />
              ))}
            </tbody>
          </table>
          <dl className="ml-auto mt-4 grid w-64 grid-cols-2 gap-y-1 text-sm">
            <dt className="text-muted-foreground">{t("orders.subtotal")}</dt>
            <dd className="text-right tabular-nums">{formatMoney(totals.net, currency)}</dd>
            <dt className="text-muted-foreground">{t("orders.taxTotal")}</dt>
            <dd className="text-right tabular-nums">{formatMoney(totals.tax, currency)}</dd>
            <dt className="font-medium">{t("orders.total")}</dt>
            <dd className="text-right font-medium tabular-nums">{formatMoney(totals.net + totals.tax, currency)}</dd>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-2 pt-4">
          <FieldLabel htmlFor="of-notes">{t("partners.notes")}</FieldLabel>
          <Textarea id="of-notes" maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => router.back()}>{t("common.cancel")}</Button>
        <Button onClick={submit} disabled={pending}>
          <Save className="size-4" />{t("orders.saveDraft")}
        </Button>
      </div>
    </div>
  );
}

function OrderLineRow({ kind, orgId, line, currency, defaultTax, onChange, onRemove }: {
  kind: OrderKind;
  orgId: string;
  line: OrderFormLine;
  currency: string;
  defaultTax: number;
  onChange: (patch: Partial<OrderFormLine>) => void;
  onRemove: () => void;
}) {
  const t = useTranslations();
  const qtyRef = useRef<HTMLInputElement>(null);
  const a = lineAmounts(num(line.qty), num(line.unit_price), num(line.discount_pct), num(line.tax_rate));
  return (
    <tr className="border-t align-top">
      <td className="py-1.5 pr-2">
        <VariantPicker
          orgId={orgId}
          stockableOnly={false}
          value={line.variant}
          className="w-full"
          onChange={(hit) => {
            onChange({
              variant: hit,
              unit_price: String(kind === "purchase" ? hit.cost_price : hit.sale_price),
              tax_rate: String(hit.tax_rate ?? defaultTax),
            });
            setTimeout(() => qtyRef.current?.select(), 50);
          }}
        />
      </td>
      <td className="py-1.5 pr-2">
        <Input ref={qtyRef} className="h-8 text-right" inputMode="decimal" aria-label={t("orders.qty")} value={line.qty} onChange={(e) => onChange({ qty: e.target.value })} />
      </td>
      <td className="py-1.5 pr-2">
        <Input className="h-8 text-right" inputMode="decimal" aria-label={t("orders.unitPrice")} value={line.unit_price} onChange={(e) => onChange({ unit_price: e.target.value })} />
      </td>
      <td className="py-1.5 pr-2">
        <Input className="h-8 text-right" inputMode="decimal" aria-label={t("orders.discount")} value={line.discount_pct} onChange={(e) => onChange({ discount_pct: e.target.value })} />
      </td>
      <td className="py-1.5 pr-2">
        <Input className="h-8 text-right" inputMode="decimal" aria-label={t("orders.vat")} value={line.tax_rate} onChange={(e) => onChange({ tax_rate: e.target.value })} />
      </td>
      <td className="py-1.5 pr-2 pt-3 text-right tabular-nums">{formatMoney(a.net + a.tax, currency)}</td>
      <td className="py-1.5">
        <Button size="icon" variant="ghost" className="size-8" aria-label={t("common.remove")} onClick={onRemove}>
          <Trash2 className="size-4" />
        </Button>
      </td>
    </tr>
  );
}
