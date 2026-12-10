"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { DataTable, type DataColumn } from "@/components/data-table/data-table";
import { TablePagination } from "@/components/data-table/table-pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelect } from "@/components/data-table/url-filters";
import { formatDate, formatMoney } from "@/lib/format";
import type { OrderListRow } from "../queries";
import { PO_STATUSES, SO_STATUSES, type OrderKind } from "../schemas";
import { OrderStatusBadge } from "./order-status-badge";

export function OrdersView({ kind, orgSlug, rows, total, page, size, canWrite }: {
  kind: OrderKind; orgSlug: string; rows: OrderListRow[]; total: number; page: number; size: number; canWrite: boolean;
}) {
  const t = useTranslations();
  const base = `/${orgSlug}/${kind === "purchase" ? "purchase-orders" : "sales-orders"}`;
  const statuses = kind === "purchase" ? PO_STATUSES : SO_STATUSES;
  const statusNs = kind === "purchase" ? "poStatus" : "soStatus";

  const columns: DataColumn<OrderListRow>[] = [
    {
      id: "number", header: t("orders.number"), sortKey: "number",
      cell: (r) => <Link href={`${base}/${r.id}`} className="font-medium text-primary hover:underline">{r.number}</Link>,
    },
    { id: "partner", header: t(kind === "purchase" ? "orders.supplier" : "orders.customer"), cell: (r) => r.partner_name },
    { id: "date", header: t("orders.orderDate"), sortKey: "order_date", cell: (r) => formatDate(r.order_date) },
    { id: "due", header: t(kind === "purchase" ? "orders.expectedDate" : "orders.deliveryDate"), cell: (r) => (r.due_date ? formatDate(r.due_date) : "—") },
    { id: "wh", header: t("fields.warehouse"), cell: (r) => r.warehouse_code },
    { id: "status", header: t("orders.status"), cell: (r) => <OrderStatusBadge kind={kind} status={r.status} /> },
    { id: "total", header: t("orders.total"), className: "text-right", sortKey: "total", cell: (r) => <span className="tabular-nums">{formatMoney(r.total, r.currency)}</span> },
  ];

  return (
    <div className="space-y-3">
      <TableToolbar showArchivedToggle={false}>
        <UrlSelect
          param="status"
          allLabel={t("orders.allStatuses")}
          options={[{ value: "open", label: t("orders.openOrders") }, ...statuses.map((s) => ({ value: s, label: t(`${statusNs}.${s}` as never) }))]}
        />
        {canWrite && (
          <Button size="sm" asChild>
            <Link href={`${base}/new`}><Plus className="size-4" />{t("common.new")}</Link>
          </Button>
        )}
      </TableToolbar>
      <DataTable columns={columns} data={rows} getRowId={(r) => r.id} />
      <TablePagination page={page} size={size} total={total} />
    </div>
  );
}
