import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shell/page-header";
import { InvoiceForm } from "@/features/invoices/components/invoice-form";
import { getDefaultTaxRate } from "@/features/orders/queries";
import { listPartnerOptions } from "@/features/partners/actions";
import { requirePermission } from "@/lib/auth/require";
import { isoDateFromToday } from "@/lib/format";

export default async function NewInvoicePage({ params, searchParams }: PageProps<"/[orgSlug]/invoices/new">) {
  const { orgSlug } = await params;
  const ctx = await requirePermission(orgSlug, "finance.write");
  const type = (await searchParams).type === "purchase" ? "purchase" : "sales";
  const [partners, defaultTax, t] = await Promise.all([
    listPartnerOptions(ctx.org.id, type === "sales" ? "customer" : "supplier"),
    getDefaultTaxRate(ctx.org.id),
    getTranslations("invoices"),
  ]);
  return (
    <div className="space-y-4">
      <PageHeader title={t(type === "sales" ? "newSales" : "newPurchase")} />
      <InvoiceForm
        type={type}
        orgSlug={orgSlug}
        orgId={ctx.org.id}
        partners={partners}
        baseCurrency={ctx.org.base_currency}
        defaultTax={defaultTax}
        today={isoDateFromToday()}
      />
    </div>
  );
}
