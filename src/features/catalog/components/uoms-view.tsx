"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataColumn } from "@/components/data-table/data-table";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { FormDialog, type FieldSpec } from "@/components/forms/form-dialog";
import { RowActions } from "@/components/forms/row-actions";
import { saveUom, setArchived } from "../master-actions";

const KINDS = ["count", "weight", "volume", "length", "area", "time"] as const;
export type UomRow = { id: string; code: string; name: string; kind: (typeof KINDS)[number]; decimals: number; archived_at: string | null };

export function UomsView({ orgId, rows, canWrite }: { orgId: string; rows: UomRow[]; canWrite: boolean }) {
  const t = useTranslations();
  const [editing, setEditing] = useState<UomRow | null>(null);
  const fields: FieldSpec[] = [
    { name: "code", label: t("fields.code"), required: true },
    { name: "name", label: t("fields.name"), required: true },
    { name: "kind", label: t("catalog.uomKind"), type: "select", required: true, options: KINDS.map((k) => ({ value: k, label: t(`uomKind.${k}`) })) },
    { name: "decimals", label: t("catalog.decimals"), type: "number", step: "1", required: true },
  ];

  const columns: DataColumn<UomRow>[] = [
    { id: "code", header: t("fields.code"), className: "w-32", cell: (r) => <span className="font-mono text-xs">{r.code}</span> },
    {
      id: "name", header: t("fields.name"),
      cell: (r) => <span className="font-medium">{r.name}{r.archived_at && <Badge variant="secondary" className="ml-2">{t("common.archived")}</Badge>}</span>,
    },
    { id: "kind", header: t("catalog.uomKind"), cell: (r) => t(`uomKind.${r.kind}`) },
    { id: "decimals", header: t("catalog.decimals"), className: "w-28 text-right", cell: (r) => r.decimals },
    {
      id: "actions", header: "", className: "w-10",
      cell: (r) => canWrite && <RowActions onEdit={() => setEditing(r)} archived={!!r.archived_at} onArchive={(a) => setArchived("uoms", r.id, a)} />,
    },
  ];

  return (
    <div className="space-y-3">
      <TableToolbar>
        {canWrite && (
          <FormDialog
            title={t("catalog.newUom")}
            fields={fields}
            defaults={{ kind: "count", decimals: 0 }}
            hidden={{ org_id: orgId }}
            action={saveUom}
            trigger={<Button size="sm"><Plus className="size-4" />{t("common.new")}</Button>}
          />
        )}
      </TableToolbar>
      <DataTable columns={columns} data={rows} getRowId={(r) => r.id} />
      {editing && (
        <FormDialog
          open
          onOpenChange={(o) => !o && setEditing(null)}
          title={t("catalog.editUom")}
          fields={fields}
          defaults={{ code: editing.code, name: editing.name, kind: editing.kind, decimals: editing.decimals }}
          hidden={{ org_id: orgId, id: editing.id }}
          action={saveUom}
        />
      )}
    </div>
  );
}
