"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Ban, CheckCircle2, FileText, Lock, Printer, RefreshCw, Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmAction } from "@/features/stock/components/doc-actions";
import { formatDate, formatMoney, formatQty } from "@/lib/format";
import { invoiceFromOrder, orderAction } from "../actions";
import type { OrderDetail } from "../queries";
import { FulfilDialog } from "./fulfil-dialog";
import { OrderStatusBadge } from "./order-status-badge";

export function OrderDetailView({ orgSlug, order, locations, canWrite, canFulfil, canInvoice, invoicing }: {
  orgSlug: string;
  order: OrderDetail;
  locations: { id: string; path: string }[];
  canWrite: boolean;
  canFulfil: boolean;
  canInvoice: boolean;
  invoicing: boolean;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const { kind, status } = order;
  const isPo = kind === "purchase";
  const open = isPo ? ["ordered", "partial"].includes(status) : ["confirmed", "partial"].includes(status);
  const invoiceable = order.lines.some((l) => l.done_qty - l.returned_qty - l.invoiced_qty > 0);
  const short = !isPo && open && order.lines.some((l) => l.stockable && l.qty - l.done_qty - l.reserved_qty > 0);
  const act = (a: Parameters<typeof orderAction>[2]) => () => orderAction(kind, order.id, a);

  const createInvoice = () =>
    startTransition(async () => {
      const res = await invoiceFromOrder(kind, order.id);
      if (!res.ok) { toast.error(t(res.messageKey as never)); return; }
      router.push(`/${orgSlug}/invoices/${res.data!.id}`);
    });

  return (
    <div className="print-doc space-y-4">
      <h1 className="hidden font-heading text-xl print:block">{t(isPo ? "orders.purchase" : "orders.sales")} {order.number}</h1>
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <OrderStatusBadge kind={kind} status={status} />
        <div className="ml-auto flex flex-wrap gap-2">
          {canWrite && status === "draft" && (
            <ConfirmAction
              label={t(isPo ? "orders.placeOrder" : "orders.confirm")}
              icon={isPo ? <Send className="size-4" /> : <CheckCircle2 className="size-4" />}
              title={t(isPo ? "orders.placeOrderTitle" : "orders.confirmTitle")}
              description={t(isPo ? "orders.placeOrderDesc" : "orders.confirmDesc")}
              run={act(isPo ? "order" : "confirm")}
              successKey="common.saved"
            />
          )}
          {canFulfil && open && <FulfilDialog kind={kind} orderId={order.id} lines={order.lines} locations={locations} />}
          {canWrite && short && (
            <Button size="sm" variant="outline" disabled={pending} onClick={() => startTransition(async () => {
              const res = await orderAction(kind, order.id, "reserve");
              if (res.ok) toast.success(t("common.saved")); else toast.error(t(res.messageKey as never));
            })}>
              <RefreshCw className="size-4" />{t("orders.reserve")}
            </Button>
          )}
          {invoicing && canInvoice && invoiceable && (
            <Button size="sm" variant="outline" disabled={pending} onClick={createInvoice}>
              <FileText className="size-4" />{t("orders.createInvoice")}
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => window.print()}>
            <Printer className="size-4" />{t("orders.print")}
          </Button>
          {canWrite && open && (
            <ConfirmAction
              label={t("orders.close")} icon={<Lock className="size-4" />} variant="outline"
              title={t("orders.closeTitle")} description={t("orders.closeDesc")} run={act("close")} successKey="common.saved"
            />
          )}
          {canWrite && (status === "draft" || (status === (isPo ? "ordered" : "confirmed") && !order.docs.length)) && (
            <ConfirmAction
              label={t("orders.cancelOrder")} icon={<Ban className="size-4" />} variant="destructive"
              title={t("orders.cancelTitle")} description={t("orders.cancelDesc")} run={act("cancel")} successKey="common.saved"
            />
          )}
        </div>
      </div>

      <Card>
        <CardContent className="grid gap-4 pt-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <Info label={t(isPo ? "orders.supplier" : "orders.customer")}>
            <div className="font-medium">{order.partner_name}</div>
            {order.partner_tax_no && <div className="text-muted-foreground">{order.partner_tax_office} · {order.partner_tax_no}</div>}
            {order.partner_address && <div className="whitespace-pre-line text-muted-foreground">{order.partner_address}</div>}
          </Info>
          <Info label={t("fields.warehouse")}>{order.warehouse_label}</Info>
          <Info label={t("orders.orderDate")}>
            {formatDate(order.order_date)}
            {order.due_date && <div className="text-muted-foreground">{t(isPo ? "orders.expectedDate" : "orders.deliveryDate")}: {formatDate(order.due_date)}</div>}
          </Info>
          <Info label={t(isPo ? "orders.supplierRef" : "orders.customerRef")}>{order.reference ?? "—"}</Info>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="overflow-x-auto pt-4">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-2 font-medium">{t("orders.product")}</th>
                <th className="py-2 text-right font-medium">{t("orders.qty")}</th>
                <th className="py-2 text-right font-medium">{t("orders.unitPrice")}</th>
                <th className="py-2 text-right font-medium">{t("orders.discount")}</th>
                <th className="py-2 text-right font-medium">{t("orders.vat")}</th>
                <th className="py-2 text-right font-medium">{t("orders.lineTotal")}</th>
                {status !== "draft" && (
                  <th className="py-2 text-right font-medium print:hidden">{t(isPo ? "orders.receivedQty" : "orders.shippedQty")}</th>
                )}
                {!isPo && open && <th className="py-2 text-right font-medium print:hidden">{t("orders.reservedQty")}</th>}
              </tr>
            </thead>
            <tbody>
              {order.lines.map((l) => (
                <tr key={l.id} className="border-t">
                  <td className="py-1.5 pr-2">
                    <div className="font-medium">{l.description ?? `${l.product_name}${l.variant_name ? ` · ${l.variant_name}` : ""}`}</div>
                    <div className="text-xs text-muted-foreground">{l.sku}</div>
                  </td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">{formatQty(l.qty, 4)} {l.uom_code}</td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">{formatMoney(l.unit_price, order.currency)}</td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">{l.discount_pct ? `%${formatQty(l.discount_pct, 2)}` : "—"}</td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">%{formatQty(l.tax_rate, 2)}</td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">{formatMoney(l.line_net + l.line_tax, order.currency)}</td>
                  {status !== "draft" && (
                    <td className="py-1.5 pr-2 text-right tabular-nums print:hidden">
                      <span className={l.done_qty >= l.qty ? "text-primary" : ""}>{formatQty(l.done_qty, 4)}</span>
                      {l.returned_qty > 0 && <span className="text-xs text-muted-foreground"> (−{formatQty(l.returned_qty, 4)})</span>}
                    </td>
                  )}
                  {!isPo && open && (
                    <td className="py-1.5 text-right tabular-nums print:hidden">
                      {l.stockable ? (
                        <span className={l.reserved_qty < l.qty - l.done_qty ? "text-warning" : ""}>{formatQty(l.reserved_qty, 4)}</span>
                      ) : "—"}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="ml-auto mt-4 grid w-64 grid-cols-2 gap-y-1 text-sm">
            <dt className="text-muted-foreground">{t("orders.subtotal")}</dt>
            <dd className="text-right tabular-nums">{formatMoney(order.subtotal, order.currency)}</dd>
            <dt className="text-muted-foreground">{t("orders.taxTotal")}</dt>
            <dd className="text-right tabular-nums">{formatMoney(order.tax_total, order.currency)}</dd>
            <dt className="font-medium">{t("orders.total")}</dt>
            <dd className="text-right font-medium tabular-nums">{formatMoney(order.total, order.currency)}</dd>
          </dl>
          {order.notes && <p className="mt-4 whitespace-pre-line text-sm text-muted-foreground">{order.notes}</p>}
        </CardContent>
      </Card>

      {(order.docs.length > 0 || order.invoices.length > 0) && (
        <div className="grid gap-4 md:grid-cols-2 print:hidden">
          {order.docs.length > 0 && (
            <Card>
              <CardHeader><CardTitle className="text-base">{t(isPo ? "nav.receipts" : "nav.shipments")}</CardTitle></CardHeader>
              <CardContent className="space-y-1 text-sm">
                {order.docs.map((d) => (
                  <div key={d.id} className="flex justify-between">
                    <span className="font-medium">{d.number}</span>
                    <span className="text-muted-foreground">{formatDate(d.posted_at)} · {formatQty(d.qty, 4)}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
          {order.invoices.length > 0 && (
            <Card>
              <CardHeader><CardTitle className="text-base">{t("nav.invoices")}</CardTitle></CardHeader>
              <CardContent className="space-y-1 text-sm">
                {order.invoices.map((i) => (
                  <Link key={i.id} href={`/${orgSlug}/invoices/${i.id}`} className="flex justify-between hover:underline">
                    <span className="font-medium">{i.number}</span>
                    <span className="flex items-center gap-2">
                      <Badge variant="outline">{t(`invoiceStatus.${i.status}` as never)}</Badge>
                      {formatMoney(i.total, order.currency)}
                    </span>
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div>{children}</div>
    </div>
  );
}
