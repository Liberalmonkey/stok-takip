"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ImageIcon, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataColumn } from "@/components/data-table/data-table";
import { TablePagination } from "@/components/data-table/table-pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { RowActions } from "@/components/forms/row-actions";
import { formatMoney } from "@/lib/format";
import { setArchived } from "../master-actions";

export type ProductListRow = {
  id: string;
  name: string;
  type: string;
  is_active: boolean;
  archived_at: string | null;
  category: string | null;
  brand: string | null;
  uom: string | null;
  sku: string | null;
  barcode: string | null;
  sale_price: number | null;
  variant_count: number;
  thumb: string | null;
};

type Props = {
  orgSlug: string; rows: ProductListRow[]; total: number; page: number; size: number;
  canWrite: boolean; currency: string; showVariants: boolean;
};

export function ProductsView({ orgSlug, rows, total, page, size, canWrite, currency, showVariants }: Props) {
  const t = useTranslations();
  const router = useRouter();
  const open = (r: ProductListRow) => router.push(`/${orgSlug}/products/${r.id}`);

  const columns: DataColumn<ProductListRow>[] = [
    {
      id: "thumb", header: "", className: "w-12",
      cell: (r) => r.thumb
        // eslint-disable-next-line @next/next/no-img-element -- signed storage URL
        ? <img src={r.thumb} alt="" className="size-8 rounded-md object-cover" />
        : <div className="flex size-8 items-center justify-center rounded-md bg-muted"><ImageIcon className="size-4 text-muted-foreground" /></div>,
    },
    {
      id: "name", header: t("fields.name"), sortKey: "name",
      cell: (r) => (
        <div className="flex flex-col">
          <span className="font-medium">
            {r.name}
            {!r.is_active && <Badge variant="outline" className="ml-2">{t("common.inactive")}</Badge>}
            {r.archived_at && <Badge variant="secondary" className="ml-2">{t("common.archived")}</Badge>}
          </span>
          {r.category && <span className="text-xs text-muted-foreground">{r.category}</span>}
        </div>
      ),
    },
    { id: "sku", header: t("fields.sku"), cell: (r) => <span className="font-mono text-xs">{r.sku}</span> },
    { id: "barcode", header: t("fields.barcode"), cell: (r) => <span className="font-mono text-xs text-muted-foreground">{r.barcode}</span> },
    { id: "brand", header: t("fields.brand"), cell: (r) => r.brand },
    ...(showVariants ? [{ id: "variants", header: t("product.variants"), className: "w-24 text-right", cell: (r: ProductListRow) => r.variant_count }] : []),
    { id: "price", header: t("fields.salePrice"), className: "w-32 text-right", cell: (r) => (r.sale_price != null ? formatMoney(r.sale_price, currency) : "—") },
    {
      id: "actions", header: "", className: "w-10",
      cell: (r) => canWrite && (
        <RowActions onEdit={() => open(r)} archived={!!r.archived_at} onArchive={(a) => setArchived("products", r.id, a)} />
      ),
    },
  ];

  return (
    <div className="space-y-3">
      <TableToolbar>
        {canWrite && (
          <Button size="sm" asChild>
            <Link href={`/${orgSlug}/products/new`}><Plus className="size-4" />{t("product.new")}</Link>
          </Button>
        )}
      </TableToolbar>
      <DataTable columns={columns} data={rows} getRowId={(r) => r.id} onRowClick={open} />
      <TablePagination page={page} size={size} total={total} />
    </div>
  );
}
