"use client";

import { useState } from "react";
import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataColumn } from "@/components/data-table/data-table";
import { formatDate, formatMoney, formatQty, isoDateFromToday } from "@/lib/format";
import type { WarehouseOption } from "../queries";
import { QuickAdjustDialog, type QuickAdjustTarget } from "./quick-adjust-dialog";

export type StockRow = {
  key: string;
  variant_id: string;
  product_id: string;
  product_name: string;
  sku: string;
  variant_name: string | null;
  warehouse_id: string;
  warehouse_code: string;
  location_id: string | null;
  location_code: string | null;
  lot_id: string | null;
  lot_no: string | null;
  expiry_date: string | null;
  uom_code: string;
  on_hand: number;
  reserved: number;
  available: number;
  avg_cost: number;
  stock_value: number;
  reorder_point: number;
  tracking: "none" | "lot" | "serial";
};

export function StockLevelsView({ orgSlug, orgId, rows, warehouses, byLocation, currency, canWrite }: {
  orgSlug: string; orgId: string; rows: StockRow[]; warehouses: WarehouseOption[];
  byLocation: boolean; currency: string; canWrite: boolean;
}) {
  const t = useTranslations();
  const [target, setTarget] = useState<QuickAdjustTarget | null>(null);
  const today = isoDateFromToday();

  // Lot/serial items need an explicit lot (location view) or the full document form.
  const canQuickAdjust = (r: StockRow) =>
    canWrite && (r.tracking === "none" || (r.tracking === "lot" && byLocation && !!r.lot_id));

  const columns: DataColumn<StockRow>[] = [
    {
      id: "product", header: t("fields.name"), sortKey: "product_name",
      cell: (r) => (
        <Link href={`/${orgSlug}/products/${r.product_id}`} className="flex flex-col hover:underline" onClick={(e) => e.stopPropagation()}>
          <span className="font-medium">{r.product_name}{r.variant_name ? ` · ${r.variant_name}` : ""}</span>
          <span className="font-mono text-xs text-muted-foreground">{r.sku}</span>
        </Link>
      ),
    },
    { id: "warehouse", header: t("fields.warehouse"), className: "w-24", cell: (r) => <span className="font-mono text-xs">{r.warehouse_code}</span> },
    ...(byLocation
      ? [
          { id: "location", header: t("stock.location"), className: "w-28", cell: (r: StockRow) => <span className="font-mono text-xs">{r.location_code}</span> },
          {
            id: "lot", header: t("stock.lot"), className: "w-40",
            cell: (r: StockRow) => r.lot_no && (
              <span className="text-xs">
                {r.lot_no}
                {r.expiry_date && (
                  <Badge variant={r.expiry_date < today ? "destructive" : "outline"} className="ml-1">{formatDate(r.expiry_date)}</Badge>
                )}
              </span>
            ),
          },
        ]
      : []),
    {
      id: "on_hand", header: t("stock.onHand"), sortKey: "on_hand", className: "w-28 text-right",
      cell: (r) => <span className="tabular-nums">{formatQty(r.on_hand, 4)} <span className="text-xs text-muted-foreground">{r.uom_code}</span></span>,
    },
    { id: "reserved", header: t("stock.reserved"), className: "w-24 text-right", cell: (r) => <span className="tabular-nums text-muted-foreground">{formatQty(r.reserved, 4)}</span> },
    {
      id: "available", header: t("stock.available"), sortKey: "available", className: "w-28 text-right",
      cell: (r) => (
        <span className="tabular-nums font-medium">
          {formatQty(r.available, 4)}
          {!byLocation && r.reorder_point > 0 && r.available <= r.reorder_point && (
            <Badge variant="destructive" className="ml-2">{t("stock.low")}</Badge>
          )}
        </span>
      ),
    },
    { id: "avg_cost", header: t("stock.avgCost"), className: "w-28 text-right", cell: (r) => <span className="tabular-nums">{formatMoney(r.avg_cost, currency)}</span> },
    { id: "value", header: t("stock.value"), sortKey: "stock_value", className: "w-32 text-right", cell: (r) => <span className="tabular-nums">{formatMoney(r.stock_value, currency)}</span> },
    {
      id: "actions", header: "", className: "w-10",
      cell: (r) => canQuickAdjust(r) && (
        <Button
          variant="ghost" size="icon" className="size-7" aria-label={t("stock.quickAdjust")} title={t("stock.quickAdjust")}
          onClick={(e) => {
            e.stopPropagation();
            setTarget({
              variantId: r.variant_id,
              label: `${r.product_name}${r.variant_name ? ` · ${r.variant_name}` : ""}`,
              warehouseId: r.warehouse_id,
              locationId: r.location_id ?? undefined,
              lotId: r.lot_id,
              lotNo: r.lot_no,
              onHand: r.on_hand,
              uom: r.uom_code,
            });
          }}
        >
          <SlidersHorizontal className="size-4" />
        </Button>
      ),
    },
  ];

  return (
    <>
      <DataTable columns={columns} data={rows} getRowId={(r) => r.key} />
      {target && <QuickAdjustDialog orgId={orgId} warehouses={warehouses} target={target} onClose={() => setTarget(null)} />}
    </>
  );
}
