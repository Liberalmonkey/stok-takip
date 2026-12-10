"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataColumn } from "@/components/data-table/data-table";
import { FormDialog, type FieldSpec } from "@/components/forms/form-dialog";
import { RowActions } from "@/components/forms/row-actions";
import { saveLocation, setSettingsArchived } from "../actions";

const TYPES = ["zone", "aisle", "rack", "shelf", "bin"] as const;
export type LocationRow = {
  id: string; parent_id: string | null; code: string; name: string | null; type: (typeof TYPES)[number];
  is_pickable: boolean; is_default: boolean; archived_at: string | null; path: string; depth: number;
};

export function LocationsView({ orgId, warehouseId, rows, showArchived }: {
  orgId: string; warehouseId: string; rows: LocationRow[]; showArchived: boolean;
}) {
  const t = useTranslations();
  const [editing, setEditing] = useState<LocationRow | null>(null);
  const visible = rows.filter((r) => (showArchived ? r.archived_at : !r.archived_at));

  const fieldsFor = (self?: LocationRow): FieldSpec[] => [
    { name: "code", label: t("fields.code"), required: true, description: t("settings.locationCodeHint") },
    { name: "name", label: t("fields.name") },
    {
      name: "parent_id", label: t("settings.parentLocation"), type: "select", nullable: true,
      options: rows
        .filter((r) => !r.archived_at && (!self || (r.id !== self.id && !r.path.startsWith(self.path + "/"))))
        .map((r) => ({ value: r.id, label: r.path })),
    },
    { name: "type", label: t("fields.type"), type: "select", required: true, options: TYPES.map((v) => ({ value: v, label: t(`locationType.${v}`) })) },
    { name: "is_pickable", label: t("fields.pickable"), type: "switch" },
  ];

  const columns: DataColumn<LocationRow>[] = [
    {
      id: "path", header: t("fields.code"),
      cell: (r) => (
        <span style={{ paddingLeft: r.depth * 20 }} className="font-mono text-xs">
          {r.depth > 0 && <span className="mr-1 text-muted-foreground">└</span>}
          {r.code}
          {r.is_default && <Badge variant="secondary" className="ml-2 font-sans">{t("product.default")}</Badge>}
          {r.archived_at && <Badge variant="secondary" className="ml-2 font-sans">{t("common.archived")}</Badge>}
        </span>
      ),
    },
    { id: "name", header: t("fields.name"), cell: (r) => r.name },
    { id: "type", header: t("fields.type"), cell: (r) => t(`locationType.${r.type}`) },
    { id: "pickable", header: t("fields.pickable"), className: "w-28", cell: (r) => (r.is_pickable ? "✓" : "—") },
    {
      id: "actions", header: "", className: "w-10",
      cell: (r) => (
        <RowActions
          onEdit={() => setEditing(r)}
          archived={!!r.archived_at}
          onArchive={r.is_default ? undefined : (a) => setSettingsArchived("locations", r.id, a)}
        />
      ),
    },
  ];

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <FormDialog
          title={t("settings.newLocation")}
          fields={fieldsFor()}
          defaults={{ type: "bin", is_pickable: true }}
          hidden={{ org_id: orgId, warehouse_id: warehouseId }}
          action={saveLocation}
          trigger={<Button size="sm"><Plus className="size-4" />{t("settings.newLocation")}</Button>}
        />
      </div>
      <DataTable columns={columns} data={visible} getRowId={(r) => r.id} />
      {editing && (
        <FormDialog
          open
          onOpenChange={(o) => !o && setEditing(null)}
          title={t("settings.editLocation")}
          fields={fieldsFor(editing)}
          defaults={{ code: editing.code, name: editing.name, parent_id: editing.parent_id, type: editing.type, is_pickable: editing.is_pickable }}
          hidden={{ org_id: orgId, warehouse_id: warehouseId, id: editing.id }}
          action={saveLocation}
        />
      )}
    </div>
  );
}
