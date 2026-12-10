"use client";

import { useState, useTransition } from "react";
import { Undo2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { DataTable, type DataColumn } from "@/components/data-table/data-table";
import { formatDateTime, formatMoney, formatQty } from "@/lib/format";
import { reverseMovement } from "../actions";

export type MovementRow = {
  id: string;
  movement_type: string;
  source_doc_type: string | null;
  performed_at: string;
  product_name: string;
  sku: string;
  variant_name: string | null;
  warehouse_code: string;
  location_code: string;
  lot_no: string | null;
  serial_no: string | null;
  qty: number;
  unit_cost: number;
  total_cost: number;
  currency: string;
  source_number: string | null;
  reason_code: string | null;
  note: string | null;
  performed_by_name: string | null;
  is_reversed: boolean;
};

const NOT_REVERSIBLE = new Set(["reversal", "transfer_out", "transfer_in"]);
// Order documents are corrected with returns, not ledger reversals (the DB rejects them too).
const ORDER_SOURCES = new Set(["goods_receipt", "shipment", "return"]);

export function MovementsView({ rows, canWrite }: { rows: MovementRow[]; canWrite: boolean }) {
  const t = useTranslations();
  const [target, setTarget] = useState<MovementRow | null>(null);
  const [reason, setReason] = useState("");
  const [pending, startTransition] = useTransition();

  const columns: DataColumn<MovementRow>[] = [
    { id: "date", header: t("stock.date"), sortKey: "performed_at", className: "w-36", cell: (r) => <span className="text-xs tabular-nums">{formatDateTime(r.performed_at)}</span> },
    {
      id: "type", header: t("fields.type"), className: "w-36",
      cell: (r) => (
        <span className="flex flex-col gap-0.5">
          <Badge variant={r.qty > 0 ? "secondary" : "outline"}>{t(`movementType.${r.movement_type}` as never)}</Badge>
          {r.is_reversed && <span className="text-xs text-muted-foreground">{t("stock.reversed")}</span>}
        </span>
      ),
    },
    {
      id: "product", header: t("fields.name"),
      cell: (r) => (
        <span className="flex flex-col">
          <span className="font-medium">{r.product_name}{r.variant_name ? ` · ${r.variant_name}` : ""}</span>
          <span className="font-mono text-xs text-muted-foreground">
            {r.sku}{r.lot_no ? ` · ${t("stock.lot")} ${r.lot_no}` : ""}{r.serial_no ? ` · SN ${r.serial_no}` : ""}
          </span>
        </span>
      ),
    },
    { id: "where", header: t("stock.location"), className: "w-32", cell: (r) => <span className="font-mono text-xs">{r.warehouse_code} / {r.location_code}</span> },
    {
      id: "qty", header: t("stock.qty"), className: "w-24 text-right",
      cell: (r) => <span className={`tabular-nums font-medium ${r.qty > 0 ? "text-success" : "text-destructive"}`}>{r.qty > 0 ? "+" : ""}{formatQty(r.qty, 4)}</span>,
    },
    { id: "cost", header: t("stock.unitCost"), className: "w-28 text-right", cell: (r) => <span className="tabular-nums">{formatMoney(r.unit_cost, r.currency)}</span> },
    { id: "total", header: t("stock.value"), className: "w-28 text-right", cell: (r) => <span className="tabular-nums">{formatMoney(r.total_cost, r.currency)}</span> },
    {
      id: "doc", header: t("stock.document"), className: "w-40",
      cell: (r) => (
        <span className="flex flex-col text-xs">
          <span className="font-mono">{r.source_number ?? "—"}</span>
          <span className="text-muted-foreground">
            {r.reason_code ? t(`adjustReason.${r.reason_code}` as never) : ""}{r.performed_by_name ? ` · ${r.performed_by_name}` : ""}
          </span>
        </span>
      ),
    },
    {
      id: "actions", header: "", className: "w-10",
      cell: (r) => canWrite && !r.is_reversed && !NOT_REVERSIBLE.has(r.movement_type) && !ORDER_SOURCES.has(r.source_doc_type ?? "") && (
        <Button variant="ghost" size="icon" className="size-7" title={t("stock.reverse")} aria-label={t("stock.reverse")}
          onClick={(e) => { e.stopPropagation(); setTarget(r); setReason(""); }}>
          <Undo2 className="size-4" />
        </Button>
      ),
    },
  ];

  return (
    <>
      <DataTable columns={columns} data={rows} getRowId={(r) => r.id} />
      {target && (
        <Dialog open onOpenChange={(o) => !o && setTarget(null)}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle className="font-heading">{t("stock.reverseTitle")}</DialogTitle>
              <DialogDescription>{t("stock.reverseHint", { qty: formatQty(-target.qty, 4), product: target.product_name })}</DialogDescription>
            </DialogHeader>
            <Input autoFocus placeholder={t("stock.reason")} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} />
            <DialogFooter>
              <Button variant="outline" onClick={() => setTarget(null)}>{t("common.cancel")}</Button>
              <Button
                variant="destructive"
                disabled={pending}
                onClick={() => startTransition(async () => {
                  const res = await reverseMovement(target.id, reason);
                  if (res.ok) { toast.success(t("stock.reversedOk")); setTarget(null); }
                  else toast.error(t(res.messageKey as never));
                })}
              >
                {t("stock.reverse")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
