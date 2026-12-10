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
import { saveCategory, setArchived } from "../master-actions";

export type CategoryRow = {
  id: string; name: string; parent_id: string | null; sort: number;
  path: string; depth: number; archived_at: string | null;
};

export function CategoriesView({ orgId, rows, canWrite }: { orgId: string; rows: CategoryRow[]; canWrite: boolean }) {
  const t = useTranslations();
  const [editing, setEditing] = useState<CategoryRow | null>(null);

  const fieldsFor = (self?: CategoryRow): FieldSpec[] => [
    { name: "name", label: t("fields.name"), required: true },
    {
      name: "parent_id", label: t("catalog.parentCategory"), type: "select", nullable: true,
      // A category cannot be moved under itself or its descendants.
      options: rows
        .filter((r) => !r.archived_at && (!self || (r.id !== self.id && !r.path.startsWith(self.path + " › "))))
        .map((r) => ({ value: r.id, label: r.path })),
    },
    { name: "sort", label: t("fields.sort"), type: "number", step: "1" },
  ];

  const columns: DataColumn<CategoryRow>[] = [
    {
      id: "name", header: t("fields.name"),
      cell: (r) => (
        <span style={{ paddingLeft: r.depth * 20 }} className="font-medium">
          {r.depth > 0 && <span className="mr-1 text-muted-foreground">└</span>}
          {r.name}
          {r.archived_at && <Badge variant="secondary" className="ml-2">{t("common.archived")}</Badge>}
        </span>
      ),
    },
    { id: "path", header: t("catalog.path"), cell: (r) => <span className="text-muted-foreground">{r.path}</span> },
    {
      id: "actions", header: "", className: "w-10",
      cell: (r) => canWrite && (
        <RowActions onEdit={() => setEditing(r)} archived={!!r.archived_at} onArchive={(a) => setArchived("categories", r.id, a)} />
      ),
    },
  ];

  return (
    <div className="space-y-3">
      <TableToolbar>
        {canWrite && (
          <FormDialog
            title={t("catalog.newCategory")}
            fields={fieldsFor()}
            hidden={{ org_id: orgId }}
            action={saveCategory}
            trigger={<Button size="sm"><Plus className="size-4" />{t("common.new")}</Button>}
          />
        )}
      </TableToolbar>
      <DataTable columns={columns} data={rows} getRowId={(r) => r.id} />
      {editing && (
        <FormDialog
          open
          onOpenChange={(o) => !o && setEditing(null)}
          title={t("catalog.editCategory")}
          fields={fieldsFor(editing)}
          defaults={{ name: editing.name, parent_id: editing.parent_id, sort: editing.sort }}
          hidden={{ org_id: orgId, id: editing.id }}
          action={saveCategory}
        />
      )}
    </div>
  );
}
