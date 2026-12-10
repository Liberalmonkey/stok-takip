"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Ban, CheckCircle2, Printer, Trash2, Wallet } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConfirmAction } from "@/features/stock/components/doc-actions";
import { formatDate, formatMoney, formatQty } from "@/lib/format";
import { invoiceAction, recordPayment } from "../actions";
import type { InvoiceDetail } from "../queries";
import { InvoiceStatusBadge } from "./invoice-status-badge";

const METHODS = ["bank", "cash", "card", "other"] as const;

export function InvoiceDetailView({ orgSlug, invoice, canWrite, today }: {
  orgSlug: string; invoice: InvoiceDetail; canWrite: boolean; today: string;
}) {
  const t = useTranslations();
  const router = useRouter();
  const balance = invoice.total - invoice.paid_total;
  const overdue = ["issued", "partially_paid"].includes(invoice.status) && invoice.due_date != null && invoice.due_date < today;
  const order = invoice.so
    ? { href: `/${orgSlug}/sales-orders/${invoice.so.id}`, number: invoice.so.number }
    : invoice.po
      ? { href: `/${orgSlug}/purchase-orders/${invoice.po.id}`, number: invoice.po.number }
      : null;

  return (
    <div className="print-doc space-y-4">
      <h1 className="hidden font-heading text-xl print:block">{t(`invoiceType.${invoice.type}`)} {invoice.number}</h1>
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <InvoiceStatusBadge status={invoice.status} />
        {overdue && <Badge variant="destructive">{t("invoices.overdue")}</Badge>}
        <div className="ml-auto flex flex-wrap gap-2">
          {canWrite && invoice.status === "draft" && (
            <ConfirmAction
              label={t("invoices.issue")} icon={<CheckCircle2 className="size-4" />}
              title={t("invoices.issueTitle")} description={t("invoices.issueDesc")}
              run={() => invoiceAction(invoice.id, "issue")} successKey="common.saved"
            />
          )}
          {canWrite && ["issued", "partially_paid"].includes(invoice.status) && (
            <PaymentDialog invoiceId={invoice.id} balance={balance} currency={invoice.currency} today={today} />
          )}
          <Button size="sm" variant="outline" onClick={() => window.print()}><Printer className="size-4" />{t("orders.print")}</Button>
          {canWrite && invoice.status === "issued" && invoice.paid_total === 0 && (
            <ConfirmAction
              label={t("invoices.void")} icon={<Ban className="size-4" />} variant="destructive"
              title={t("invoices.voidTitle")} description={t("invoices.voidDesc")}
              run={() => invoiceAction(invoice.id, "void")} successKey="common.saved"
            />
          )}
          {canWrite && invoice.status === "draft" && (
            <ConfirmAction
              label={t("invoices.delete")} icon={<Trash2 className="size-4" />} variant="destructive"
              title={t("invoices.deleteTitle")} description={t("invoices.deleteDesc")}
              run={async () => {
                const res = await invoiceAction(invoice.id, "delete");
                if (res.ok) router.push(`/${orgSlug}/invoices`);
                return res;
              }}
              successKey="common.saved"
            />
          )}
        </div>
      </div>

      <Card>
        <CardContent className="grid gap-4 pt-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="text-xs text-muted-foreground">{t(invoice.type === "sales" ? "orders.customer" : "orders.supplier")}</div>
            <div className="font-medium">{invoice.partner.name}</div>
            {invoice.partner.tax_no && <div className="text-muted-foreground">{invoice.partner.tax_office} · {invoice.partner.tax_no}</div>}
            {invoice.partner_address && <div className="whitespace-pre-line text-muted-foreground">{invoice.partner_address}</div>}
          </div>
          <div>
            <div className="text-xs text-muted-foreground">{t("invoices.issueDate")}</div>
            <div>{formatDate(invoice.issue_date)}</div>
            {invoice.due_date && <div className={overdue ? "text-destructive" : "text-muted-foreground"}>{t("invoices.dueDate")}: {formatDate(invoice.due_date)}</div>}
          </div>
          <div>
            <div className="text-xs text-muted-foreground">{t("orders.order")}</div>
            {order ? <Link href={order.href} className="font-mono text-xs text-primary hover:underline print:no-underline">{order.number}</Link> : "—"}
            {invoice.partner_ref && <div className="text-muted-foreground">{t("invoices.partnerRef")}: {invoice.partner_ref}</div>}
          </div>
          <div>
            <div className="text-xs text-muted-foreground">{t("invoices.balance")}</div>
            <div className="text-lg font-medium tabular-nums">{formatMoney(balance, invoice.currency)}</div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="overflow-x-auto pt-4">
          <table className="w-full min-w-[680px] text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-2 font-medium">{t("fields.description")}</th>
                <th className="py-2 text-right font-medium">{t("orders.qty")}</th>
                <th className="py-2 text-right font-medium">{t("orders.unitPrice")}</th>
                <th className="py-2 text-right font-medium">{t("orders.discount")}</th>
                <th className="py-2 text-right font-medium">{t("orders.vat")}</th>
                <th className="py-2 text-right font-medium">{t("orders.lineTotal")}</th>
              </tr>
            </thead>
            <tbody>
              {invoice.lines.map((l) => (
                <tr key={l.id} className="border-t">
                  <td className="py-1.5 pr-2">
                    <div>{l.description}</div>
                    {l.sku && <div className="text-xs text-muted-foreground">{l.sku}</div>}
                  </td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">{formatQty(l.qty, 4)}</td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">{formatMoney(l.unit_price, invoice.currency)}</td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">{l.discount_pct ? `%${formatQty(l.discount_pct, 2)}` : "—"}</td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">%{formatQty(l.tax_rate, 2)}</td>
                  <td className="py-1.5 text-right tabular-nums">{formatMoney(l.line_net + l.line_tax, invoice.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="ml-auto mt-4 grid w-64 grid-cols-2 gap-y-1 text-sm">
            <dt className="text-muted-foreground">{t("orders.subtotal")}</dt><dd className="text-right tabular-nums">{formatMoney(invoice.subtotal, invoice.currency)}</dd>
            <dt className="text-muted-foreground">{t("orders.taxTotal")}</dt><dd className="text-right tabular-nums">{formatMoney(invoice.tax_total, invoice.currency)}</dd>
            <dt className="font-medium">{t("orders.total")}</dt><dd className="text-right font-medium tabular-nums">{formatMoney(invoice.total, invoice.currency)}</dd>
            {invoice.paid_total > 0 && (
              <>
                <dt className="text-muted-foreground">{t("invoices.paid")}</dt><dd className="text-right tabular-nums">−{formatMoney(invoice.paid_total, invoice.currency)}</dd>
                <dt className="font-medium">{t("invoices.balance")}</dt><dd className="text-right font-medium tabular-nums">{formatMoney(balance, invoice.currency)}</dd>
              </>
            )}
          </dl>
          {invoice.notes && <p className="mt-4 whitespace-pre-line text-sm text-muted-foreground">{invoice.notes}</p>}
        </CardContent>
      </Card>

      {invoice.payments.length > 0 && (
        <Card className="print:hidden">
          <CardHeader><CardTitle className="text-base">{t("nav.payments")}</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            {invoice.payments.map((p) => (
              <div key={p.id} className="flex justify-between gap-2">
                <span><span className="font-mono text-xs font-medium">{p.number}</span> · {t(`paymentMethod.${p.method}`)}{p.reference ? ` · ${p.reference}` : ""}</span>
                <span className="tabular-nums">{formatDate(p.paid_at)} · {formatMoney(p.amount, invoice.currency)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function PaymentDialog({ invoiceId, balance, currency, today }: { invoiceId: string; balance: number; currency: string; today: string }) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [amount, setAmount] = useState(String(balance));
  const [method, setMethod] = useState<(typeof METHODS)[number]>("bank");
  const [paidAt, setPaidAt] = useState(today);
  const [reference, setReference] = useState("");
  const idem = useMemo(() => crypto.randomUUID(), [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = () =>
    startTransition(async () => {
      const res = await recordPayment({
        invoice_id: invoiceId, amount: Number(amount.replace(",", ".")), method, paid_at: paidAt, reference, idempotency_key: idem,
      });
      if (!res.ok) { toast.error(t(res.messageKey as never)); return; }
      toast.success(t("invoices.paymentRecorded"));
      setOpen(false);
    });

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setAmount(String(balance)); }}>
      <DialogTrigger asChild><Button size="sm"><Wallet className="size-4" />{t("invoices.recordPayment")}</Button></DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle className="font-heading">{t("invoices.recordPayment")}</DialogTitle></DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="space-y-4">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="pay-amount">{t("invoices.amount")} ({currency})</FieldLabel>
              <Input id="pay-amount" inputMode="decimal" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="pay-method">{t("invoices.method")}</FieldLabel>
              <Select value={method} onValueChange={(v) => setMethod(v as (typeof METHODS)[number])}>
                <SelectTrigger id="pay-method" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{METHODS.map((m) => <SelectItem key={m} value={m}>{t(`paymentMethod.${m}`)}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="pay-date">{t("invoices.paidAt")}</FieldLabel>
              <Input id="pay-date" type="date" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="pay-ref">{t("invoices.reference")}</FieldLabel>
              <Input id="pay-ref" maxLength={100} value={reference} onChange={(e) => setReference(e.target.value)} />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
            <Button type="submit" disabled={pending}>{t("common.save")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
