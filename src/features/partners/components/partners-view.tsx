"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataColumn } from "@/components/data-table/data-table";
import { TablePagination } from "@/components/data-table/table-pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { FormDialog, type FieldSpec } from "@/components/forms/form-dialog";
import { RowActions } from "@/components/forms/row-actions";
import { formatMoney } from "@/lib/format";
import { savePartner, setPartnerArchived } from "../actions";

export type PartnerRow = {
  id: string;
  code: string | null;
  name: string;
  kind: "company" | "person";
  is_supplier: boolean;
  is_customer: boolean;
  tax_no: string | null;
  tax_office: string | null;
  contact_name: string | null;
  phone: string | null;
  email: string | null;
  address: { billing?: string } | null;
  currency: string;
  payment_terms_days: number;
  credit_limit: number | null;
  notes: string | null;
  archived_at: string | null;
  balance: number;
};

export function PartnersView({ orgId, role, currency, rows, total, page, size, canWrite }: {
  orgId: string;
  role: "supplier" | "customer";
  currency: string;
  rows: PartnerRow[];
  total: number;
  page: number;
  size: number;
  canWrite: boolean;
}) {
  const t = useTranslations();
  const [editing, setEditing] = useState<PartnerRow | null>(null);

  const fields: FieldSpec[] = [
    { name: "name", label: t("fields.name"), required: true },
    { name: "code", label: t("fields.code") },
    {
      name: "kind", label: t("partners.kind"), type: "select", required: true,
      options: [{ value: "company", label: t("partners.company") }, { value: "person", label: t("partners.person") }],
    },
    { name: "is_supplier", label: t("partners.isSupplier"), type: "switch" },
    { name: "is_customer", label: t("partners.isCustomer"), type: "switch" },
    { name: "tax_no", label: t("partners.taxNo") },
    { name: "tax_office", label: t("partners.taxOffice") },
    { name: "contact_name", label: t("partners.contact") },
    { name: "phone", label: t("partners.phone") },
    { name: "email", label: t("partners.email") },
    { name: "address", label: t("fields.address"), type: "textarea" },
    { name: "currency", label: t("partners.currency"), required: true },
    { name: "payment_terms_days", label: t("partners.paymentTerms"), type: "number", step: "1" },
    { name: "credit_limit", label: t("partners.creditLimit"), type: "number", step: "0.01" },
    { name: "notes", label: t("partners.notes"), type: "textarea" },
  ];

  const columns: DataColumn<PartnerRow>[] = [
    {
      id: "name", header: t("fields.name"), sortKey: "name",
      cell: (r) => (
        <div className="min-w-0">
          <div className="font-medium">
            {r.name}
            {r.is_supplier && r.is_customer && (
              <Badge variant="outline" className="ml-2">{t(role === "supplier" ? "partners.isCustomer" : "partners.isSupplier")}</Badge>
            )}
            {r.archived_at && <Badge variant="secondary" className="ml-2">{t("common.archived")}</Badge>}
          </div>
          {r.code && <div className="text-xs text-muted-foreground">{r.code}</div>}
        </div>
      ),
    },
    { id: "tax", header: t("partners.taxNo"), cell: (r) => r.tax_no ?? "—" },
    {
      id: "contact", header: t("partners.contact"),
      cell: (r) => <span className="text-muted-foreground">{[r.contact_name, r.phone, r.email].filter(Boolean).join(" · ") || "—"}</span>,
    },
    {
      id: "balance", header: t(role === "supplier" ? "partners.payable" : "partners.receivable"), className: "text-right",
      cell: (r) => <span className={r.balance > 0 ? "font-medium" : "text-muted-foreground"}>{formatMoney(r.balance, currency)}</span>,
    },
    {
      id: "actions", header: "", className: "w-10",
      cell: (r) => canWrite && (
        <RowActions onEdit={() => setEditing(r)} archived={!!r.archived_at} onArchive={(a) => setPartnerArchived(r.id, a)} />
      ),
    },
  ];

  const defaults = (p: PartnerRow | null) =>
    p
      ? {
          ...p,
          address: p.address?.billing ?? "",
          credit_limit: p.credit_limit,
        }
      : { kind: "company", is_supplier: role === "supplier", is_customer: role === "customer", currency, payment_terms_days: 0 };

  const title = t(role === "supplier" ? "partners.newSupplier" : "partners.newCustomer");
  return (
    <div className="space-y-3">
      <TableToolbar>
        {canWrite && (
          <FormDialog
            title={title}
            fields={fields}
            defaults={defaults(null)}
            hidden={{ org_id: orgId }}
            action={savePartner}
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
          title={t("partners.edit")}
          fields={fields}
          defaults={defaults(editing)}
          hidden={{ org_id: orgId, id: editing.id }}
          action={savePartner}
        />
      )}
    </div>
  );
}
