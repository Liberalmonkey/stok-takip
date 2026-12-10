"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataColumn } from "@/components/data-table/data-table";
import { TablePagination } from "@/components/data-table/table-pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { FormDialog } from "@/components/forms/form-dialog";
import { RowActions } from "@/components/forms/row-actions";
import { saveBrand, setArchived } from "../master-actions";

type Brand = { id: string; name: string; archived_at: string | null; products: { count: number }[] };

export function BrandsView({ orgId, rows, total, page, size, canWrite }: {
  orgId: string; rows: Brand[]; total: number; page: number; size: number; canWrite: boolean;
}) {
  const t = useTranslations();
  const [editing, setEditing] = useState<Brand | null>(null);
  const fields = [{ name: "name", label: t("fields.name"), required: true }];

  const columns: DataColumn<Brand>[] = [
    {
      id: "name", header: t("fields.name"), sortKey: "name",
      cell: (r) => (
        <span className="font-medium">
          {r.name} {r.archived_at && <Badge variant="secondary" className="ml-2">{t("common.archived")}</Badge>}
        </span>
      ),
    },
    { id: "products", header: t("nav.products"), className: "w-32 text-right", cell: (r) => r.products[0]?.count ?? 0 },
    {
      id: "actions", header: "", className: "w-10",
      cell: (r) => canWrite && (
        <RowActions onEdit={() => setEditing(r)} archived={!!r.archived_at} onArchive={(a) => setArchived("brands", r.id, a)} />
      ),
    },
  ];

  return (
    <div className="space-y-3">
      <TableToolbar>
        {canWrite && (
          <FormDialog
            title={t("catalog.newBrand")}
            fields={fields}
            hidden={{ org_id: orgId }}
            action={saveBrand}
            trigger={<Button size="sm"><Plus className="size-4" />{t("common.new")}</Button>}
          />
        )}
      </TableToolbar>
      <DataTable columns={columns} data={rows} getRowId={(r) => r.id} />
      <TablePagination page={page} size={size} total={total} />
      {editing && (
        <FormDialog
          open
          onOpenChange={(o) => !o && setEditing(null)}
          title={t("catalog.editBrand")}
          fields={fields}
          defaults={{ name: editing.name }}
          hidden={{ org_id: orgId, id: editing.id }}
          action={saveBrand}
        />
      )}
    </div>
  );
}
