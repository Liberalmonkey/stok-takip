"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataColumn } from "@/components/data-table/data-table";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { FormDialog, type FieldSpec } from "@/components/forms/form-dialog";
import { RowActions } from "@/components/forms/row-actions";
import { saveWarehouse, setSettingsArchived } from "../actions";

const TYPES = ["main", "store", "transit", "virtual", "third_party"] as const;
export type WarehouseRow = {
  id: string; code: string; name: string; type: (typeof TYPES)[number]; is_active: boolean;
  archived_at: string | null; branch_id: string; branch: string | null; locations: number;
};

export function WarehousesView({ orgSlug, orgId, rows, branches }: {
  orgSlug: string; orgId: string; rows: WarehouseRow[]; branches: { value: string; label: string }[];
}) {
  const t = useTranslations();
  const router = useRouter();
  const [editing, setEditing] = useState<WarehouseRow | null>(null);
  const fields: FieldSpec[] = [
    { name: "code", label: t("fields.code"), required: true },
    { name: "name", label: t("fields.name"), required: true },
    { name: "branch_id", label: t("fields.branch"), type: "select", required: true, options: branches },
    { name: "type", label: t("fields.type"), type: "select", required: true, options: TYPES.map((v) => ({ value: v, label: t(`warehouseType.${v}`) })) },
    { name: "is_active", label: t("fields.active"), type: "switch" },
  ];
  const open = (r: WarehouseRow) => router.push(`/${orgSlug}/settings/warehouses/${r.id}`);

  const columns: DataColumn<WarehouseRow>[] = [
    { id: "code", header: t("fields.code"), className: "w-28", cell: (r) => <span className="font-mono text-xs">{r.code}</span> },
    {
      id: "name", header: t("fields.name"),
      cell: (r) => (
        <span className="font-medium">
          {r.name}
          {!r.is_active && <Badge variant="outline" className="ml-2">{t("common.inactive")}</Badge>}
          {r.archived_at && <Badge variant="secondary" className="ml-2">{t("common.archived")}</Badge>}
        </span>
      ),
    },
    { id: "type", header: t("fields.type"), cell: (r) => t(`warehouseType.${r.type}`) },
    { id: "branch", header: t("fields.branch"), cell: (r) => r.branch },
    { id: "locations", header: t("settings.locations"), className: "w-28 text-right", cell: (r) => r.locations },
    {
      id: "actions", header: "", className: "w-10",
      cell: (r) => <RowActions onEdit={() => setEditing(r)} archived={!!r.archived_at} onArchive={(a) => setSettingsArchived("warehouses", r.id, a)} />,
    },
  ];

  return (
    <div className="space-y-3">
      <TableToolbar>
        <FormDialog
          title={t("settings.newWarehouse")}
          fields={fields}
          defaults={{ type: "main", is_active: true, branch_id: branches[0]?.value }}
          hidden={{ org_id: orgId }}
          action={saveWarehouse}
          trigger={<Button size="sm"><Plus className="size-4" />{t("common.new")}</Button>}
        />
      </TableToolbar>
      <DataTable columns={columns} data={rows} getRowId={(r) => r.id} onRowClick={open} />
      {editing && (
        <FormDialog
          open
          onOpenChange={(o) => !o && setEditing(null)}
          title={t("settings.editWarehouse")}
          fields={fields}
          defaults={{ code: editing.code, name: editing.name, branch_id: editing.branch_id, type: editing.type, is_active: editing.is_active }}
          hidden={{ org_id: orgId, id: editing.id }}
          action={saveWarehouse}
        />
      )}
    </div>
  );
}
