"use client";

import { useState, useTransition } from "react";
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
import { lineAmounts } from "@/features/orders/totals";
import type { PartnerOption } from "@/features/partners/actions";
import { VariantPicker, variantLabel } from "@/features/stock/components/variant-picker";
import { formatMoney } from "@/lib/format";
import { saveInvoice, type InvoiceInput } from "../actions";

type Line = { key: string; variant: VariantHit | null; description: string; qty: string; unit_price: string; discount_pct: string; tax_rate: string };
const num = (s: string) => Number(String(s).replace(",", "."));

export type InvoiceFormInitial = {
  id: string; partner_id: string; partner_ref: string | null; issue_date: string; due_date: string | null;
  currency: string; exchange_rate: number; notes: string | null;
  lines: { description: string; qty: number; unit_price: number; discount_pct: number; tax_rate: number; variant_id: string | null; sku: string | null }[];
};

/** Manual (not order-linked) invoice draft. */
export function InvoiceForm({ type, orgSlug, orgId, partners, baseCurrency, defaultTax, today, initial }: {
  type: "sales" | "purchase";
  orgSlug: string;
  orgId: string;
  partners: PartnerOption[];
  baseCurrency: string;
  defaultTax: number;
  today: string;
  initial?: InvoiceFormInitial;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [partnerId, setPartnerId] = useState(initial?.partner_id ?? "");
  const [ref, setRef] = useState(initial?.partner_ref ?? "");
  const [issueDate, setIssueDate] = useState(initial?.issue_date ?? today);
  const [dueDate, setDueDate] = useState(initial?.due_date ?? "");
  const [currency, setCurrency] = useState(initial?.currency ?? baseCurrency);
  const [rate, setRate] = useState(String(initial?.exchange_rate ?? 1));
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const mk = (): Line => ({ key: crypto.randomUUID(), variant: null, description: "", qty: "1", unit_price: "0", discount_pct: "0", tax_rate: String(defaultTax) });
  const [lines, setLines] = useState<Line[]>(() =>
    initial?.lines.length
      ? initial.lines.map((l) => ({
          key: crypto.randomUUID(),
          variant: l.variant_id ? ({ variant_id: l.variant_id, sku: l.sku ?? "", product_name: l.description, variant_name: null } as VariantHit) : null,
          description: l.description, qty: String(l.qty), unit_price: String(l.unit_price), discount_pct: String(l.discount_pct), tax_rate: String(l.tax_rate),
        }))
      : [mk()],
  );
  const upd = (key: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const totals = lines.reduce((acc, l) => {
    const a = lineAmounts(num(l.qty), num(l.unit_price), num(l.discount_pct), num(l.tax_rate));
    return { net: acc.net + a.net, tax: acc.tax + a.tax };
  }, { net: 0, tax: 0 });

  const submit = () => {
    if (!partnerId) { toast.error(t(type === "sales" ? "orders.customerRequired" : "orders.supplierRequired")); return; }
    const payload: InvoiceInput["lines"] = [];
    for (const l of lines) {
      if (!l.description.trim()) continue;
      if (!(num(l.qty) > 0)) { toast.error(t("invoices.lineInvalid")); return; }
      payload.push({
        variant_id: l.variant?.variant_id, description: l.description, qty: num(l.qty), unit_price: num(l.unit_price) || 0,
        discount_pct: num(l.discount_pct) || 0, tax_rate: num(l.tax_rate) || 0,
      });
    }
    if (!payload.length) { toast.error(t("stock.noLines")); return; }
    startTransition(async () => {
      const res = await saveInvoice({
        id: initial?.id, org_id: orgId, type, partner_id: partnerId, partner_ref: ref, issue_date: issueDate, due_date: dueDate,
        currency, exchange_rate: num(rate) || 1, notes, lines: payload,
      });
      if (!res.ok) { toast.error(t(res.messageKey as never)); return; }
      toast.success(t("common.saved"));
      if (initial) router.refresh(); else router.push(`/${orgSlug}/invoices/${res.data!.id}`);
    });
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="pt-4">
          <FieldGroup className="grid gap-4 md:grid-cols-3">
            <Field>
              <FieldLabel htmlFor="if-partner">{t(type === "sales" ? "orders.customer" : "orders.supplier")}</FieldLabel>
              <Select value={partnerId} onValueChange={(v) => { setPartnerId(v); const p = partners.find((x) => x.id === v); if (p && !initial) setCurrency(p.currency); }}>
                <SelectTrigger id="if-partner" className="w-full"><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent>{partners.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="if-ref">{t("invoices.partnerRef")}</FieldLabel>
              <Input id="if-ref" maxLength={64} value={ref} onChange={(e) => setRef(e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field>
                <FieldLabel htmlFor="if-cur">{t("partners.currency")}</FieldLabel>
                <Input id="if-cur" maxLength={3} value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} />
              </Field>
              <Field>
                <FieldLabel htmlFor="if-rate">{t("orders.exchangeRate")}</FieldLabel>
                <Input id="if-rate" inputMode="decimal" value={rate} disabled={currency === baseCurrency} onChange={(e) => setRate(e.target.value)} />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="if-issue">{t("invoices.issueDate")}</FieldLabel>
              <Input id="if-issue" type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="if-due">{t("invoices.dueDate")}</FieldLabel>
              <Input id="if-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </Field>
          </FieldGroup>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="text-base">{t("orders.lines")}</CardTitle>
          <Button size="sm" variant="outline" onClick={() => setLines((ls) => [...ls, mk()])}><Plus className="size-4" />{t("orders.addLine")}</Button>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="w-56 py-2 font-medium">{t("orders.product")}</th>
                <th className="py-2 font-medium">{t("fields.description")}</th>
                <th className="w-20 py-2 text-right font-medium">{t("orders.qty")}</th>
                <th className="w-28 py-2 text-right font-medium">{t("orders.unitPrice")}</th>
                <th className="w-20 py-2 text-right font-medium">{t("orders.discount")}</th>
                <th className="w-20 py-2 text-right font-medium">{t("orders.vat")}</th>
                <th className="w-32 py-2 text-right font-medium">{t("orders.lineTotal")}</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => {
                const a = lineAmounts(num(l.qty), num(l.unit_price), num(l.discount_pct), num(l.tax_rate));
                return (
                  <tr key={l.key} className="border-t align-top">
                    <td className="py-1.5 pr-2">
                      <VariantPicker orgId={orgId} stockableOnly={false} value={l.variant} className="w-full" onChange={(h) => upd(l.key, {
                        variant: h, description: variantLabel(h),
                        unit_price: String(type === "sales" ? h.sale_price : h.cost_price), tax_rate: String(h.tax_rate ?? defaultTax),
                      })} />
                    </td>
                    <td className="py-1.5 pr-2"><Input className="h-8" maxLength={500} aria-label={t("fields.description")} value={l.description} onChange={(e) => upd(l.key, { description: e.target.value })} /></td>
                    <td className="py-1.5 pr-2"><Input className="h-8 text-right" inputMode="decimal" aria-label={t("orders.qty")} value={l.qty} onChange={(e) => upd(l.key, { qty: e.target.value })} /></td>
                    <td className="py-1.5 pr-2"><Input className="h-8 text-right" inputMode="decimal" aria-label={t("orders.unitPrice")} value={l.unit_price} onChange={(e) => upd(l.key, { unit_price: e.target.value })} /></td>
                    <td className="py-1.5 pr-2"><Input className="h-8 text-right" inputMode="decimal" aria-label={t("orders.discount")} value={l.discount_pct} onChange={(e) => upd(l.key, { discount_pct: e.target.value })} /></td>
                    <td className="py-1.5 pr-2"><Input className="h-8 text-right" inputMode="decimal" aria-label={t("orders.vat")} value={l.tax_rate} onChange={(e) => upd(l.key, { tax_rate: e.target.value })} /></td>
                    <td className="py-1.5 pr-2 pt-3 text-right tabular-nums">{formatMoney(a.net + a.tax, currency)}</td>
                    <td className="py-1.5">
                      <Button size="icon" variant="ghost" className="size-8" aria-label={t("common.remove")} onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((x) => x.key !== l.key) : [mk()]))}><Trash2 className="size-4" /></Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <dl className="ml-auto mt-4 grid w-64 grid-cols-2 gap-y-1 text-sm">
            <dt className="text-muted-foreground">{t("orders.subtotal")}</dt><dd className="text-right tabular-nums">{formatMoney(totals.net, currency)}</dd>
            <dt className="text-muted-foreground">{t("orders.taxTotal")}</dt><dd className="text-right tabular-nums">{formatMoney(totals.tax, currency)}</dd>
            <dt className="font-medium">{t("orders.total")}</dt><dd className="text-right font-medium tabular-nums">{formatMoney(totals.net + totals.tax, currency)}</dd>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-2 pt-4">
          <FieldLabel htmlFor="if-notes">{t("partners.notes")}</FieldLabel>
          <Textarea id="if-notes" maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => router.back()}>{t("common.cancel")}</Button>
        <Button onClick={submit} disabled={pending}><Save className="size-4" />{t("orders.saveDraft")}</Button>
      </div>
    </div>
  );
}
