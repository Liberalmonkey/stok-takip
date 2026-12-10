"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { DataTable, type DataColumn } from "@/components/data-table/data-table";
import { formatDateTime, formatMoney } from "@/lib/format";

export type DocumentRow = {
  id: string; number: string; kind: string; posted_at: string; warehouse: string;
  reason_code: string | null; note: string | null; lines: number; value: number;
};

export function DocumentsView({ orgSlug, rows, currency }: { orgSlug: string; rows: DocumentRow[]; currency: string }) {
  const t = useTranslations();
  const router = useRouter();
  const columns: DataColumn<DocumentRow>[] = [
    { id: "number", header: t("stock.document"), className: "w-40", cell: (r) => <span className="font-mono text-xs font-medium">{r.number}</span> },
    { id: "kind", header: t("fields.type"), className: "w-32", cell: (r) => <Badge variant="secondary">{t(`docKind.${r.kind}` as never)}</Badge> },
    { id: "date", header: t("stock.date"), className: "w-36", cell: (r) => <span className="text-xs tabular-nums">{formatDateTime(r.posted_at)}</span> },
    { id: "warehouse", header: t("fields.warehouse"), className: "w-24", cell: (r) => <span className="font-mono text-xs">{r.warehouse}</span> },
    {
      id: "reason", header: t("stock.reason"),
      cell: (r) => (
        <span className="text-sm text-muted-foreground">
          {r.reason_code ? t(`adjustReason.${r.reason_code}` as never) : ""}{r.note ? `${r.reason_code ? " · " : ""}${r.note}` : ""}
        </span>
      ),
    },
    { id: "lines", header: t("stock.lines"), className: "w-20 text-right", cell: (r) => r.lines },
    { id: "value", header: t("stock.value"), className: "w-32 text-right", cell: (r) => <span className="tabular-nums">{formatMoney(r.value, currency)}</span> },
  ];
  return <DataTable columns={columns} data={rows} getRowId={(r) => r.id} onRowClick={(r) => router.push(`/${orgSlug}/stock/adjustments/${r.id}`)} />;
}
