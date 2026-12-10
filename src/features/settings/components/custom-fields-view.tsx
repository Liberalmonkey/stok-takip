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
import { saveCustomField, setSettingsArchived } from "../actions";

const ENTITIES = ["product", "variant", "partner", "warehouse"] as const;
const FIELD_TYPES = ["text", "number", "date", "bool", "select", "multiselect"] as const;
export type CustomFieldRow = {
  id: string; entity: (typeof ENTITIES)[number]; key: string; label: { tr?: string; en?: string };
  field_type: (typeof FIELD_TYPES)[number]; options: string[]; required: boolean; sort: number; archived_at: string | null;
};

export function CustomFieldsView({ orgId, rows }: { orgId: string; rows: CustomFieldRow[] }) {
  const t = useTranslations();
  const [editing, setEditing] = useState<CustomFieldRow | null>(null);
  const fields = (isEdit: boolean): FieldSpec[] => [
    { name: "entity", label: t("fields.entity"), type: "select", required: true, options: ENTITIES.map((e) => ({ value: e, label: t(`customFieldEntity.${e}`) })) },
    { name: "label_tr", label: `${t("fields.label")} (TR)`, required: true },
    { name: "label_en", label: `${t("fields.label")} (EN)` },
    { name: "key", label: t("fields.key"), required: true, description: t("settings.keyHint"), autoFocus: false, placeholder: isEdit ? undefined : "raf_omru" },
    { name: "field_type", label: t("fields.type"), type: "select", required: true, options: FIELD_TYPES.map((f) => ({ value: f, label: t(`customFieldType.${f}`) })) },
    { name: "options", label: t("fields.options"), description: t("settings.optionsHint") },
    { name: "required", label: t("fields.required"), type: "switch" },
    { name: "sort", label: t("fields.sort"), type: "number", step: "1" },
  ];

  const columns: DataColumn<CustomFieldRow>[] = [
    { id: "entity", header: t("fields.entity"), className: "w-32", cell: (r) => t(`customFieldEntity.${r.entity}`) },
    {
      id: "label", header: t("fields.label"),
      cell: (r) => (
        <span className="font-medium">
          {r.label.tr ?? r.key}
          {r.required && <span className="text-destructive"> *</span>}
          {r.archived_at && <Badge variant="secondary" className="ml-2">{t("common.archived")}</Badge>}
        </span>
      ),
    },
    { id: "key", header: t("fields.key"), cell: (r) => <span className="font-mono text-xs">{r.key}</span> },
    { id: "type", header: t("fields.type"), cell: (r) => t(`customFieldType.${r.field_type}`) },
    { id: "options", header: t("fields.options"), cell: (r) => <span className="text-muted-foreground">{r.options.join(", ")}</span> },
    {
      id: "actions", header: "", className: "w-10",
      cell: (r) => <RowActions onEdit={() => setEditing(r)} archived={!!r.archived_at} onArchive={(a) => setSettingsArchived("custom_field_definitions", r.id, a)} />,
    },
  ];

  return (
    <div className="space-y-3">
      <TableToolbar>
        <FormDialog
          title={t("settings.newCustomField")}
          fields={fields(false)}
          defaults={{ entity: "product", field_type: "text", sort: 0 }}
          hidden={{ org_id: orgId }}
          action={saveCustomField}
          trigger={<Button size="sm"><Plus className="size-4" />{t("common.new")}</Button>}
        />
      </TableToolbar>
      <DataTable columns={columns} data={rows} getRowId={(r) => r.id} />
      {editing && (
        <FormDialog
          open
          onOpenChange={(o) => !o && setEditing(null)}
          title={t("settings.editCustomField")}
          fields={fields(true)}
          defaults={{
            entity: editing.entity, label_tr: editing.label.tr, label_en: editing.label.en, key: editing.key,
            field_type: editing.field_type, options: editing.options.join(", "), required: editing.required, sort: editing.sort,
          }}
          hidden={{ org_id: orgId, id: editing.id }}
          action={saveCustomField}
        />
      )}
    </div>
  );
}
