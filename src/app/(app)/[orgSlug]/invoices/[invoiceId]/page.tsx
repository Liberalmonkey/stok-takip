import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shell/page-header";
import { InvoiceDetailView } from "@/features/invoices/components/invoice-detail";
import { InvoiceForm } from "@/features/invoices/components/invoice-form";
import { getInvoice } from "@/features/invoices/queries";
import { getDefaultTaxRate } from "@/features/orders/queries";
import { listPartnerOptions } from "@/features/partners/actions";
import { requirePermission } from "@/lib/auth/require";
import { isoDateFromToday } from "@/lib/format";

export default async function InvoicePage({ params }: PageProps<"/[orgSlug]/invoices/[invoiceId]">) {
  const { orgSlug, invoiceId } = await params;
  const ctx = await requirePermission(orgSlug, "finance.read");
  const invoice = await getInvoice(ctx.org.id, invoiceId);
  if (!invoice) notFound();
  const canWrite = ctx.permissions.includes("finance.write");
  // Order-linked drafts follow their order's quantities; only manual drafts are editable line by line.
  const editable = canWrite && invoice.status === "draft" && !invoice.so_id && !invoice.po_id;
  const [partners, defaultTax, t] = await Promise.all([
    editable ? listPartnerOptions(ctx.org.id, invoice.type === "sales" ? "customer" : "supplier") : [],
    editable ? getDefaultTaxRate(ctx.org.id) : 0,
    getTranslations(),
  ]);
  const today = isoDateFromToday();
  return (
    <div className="space-y-4">
      <PageHeader title={`${t(`invoiceType.${invoice.type}`)} ${invoice.number}`} description={invoice.partner.name} />
      <InvoiceDetailView orgSlug={orgSlug} invoice={invoice} canWrite={canWrite} today={today} />
      {editable && (
        <InvoiceForm
          type={invoice.type}
          orgSlug={orgSlug}
          orgId={ctx.org.id}
          partners={partners}
          baseCurrency={ctx.org.base_currency}
          defaultTax={defaultTax}
          today={today}
          initial={{
            id: invoice.id, partner_id: invoice.partner_id, partner_ref: invoice.partner_ref, issue_date: invoice.issue_date,
            due_date: invoice.due_date, currency: invoice.currency, exchange_rate: invoice.exchange_rate, notes: invoice.notes,
            lines: invoice.lines.map((l) => ({ ...l, variant_id: l.variant_id })),
          }}
        />
      )}
    </div>
  );
}
