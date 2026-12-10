import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getOrgContext } from "@/lib/auth/session";
import { columnsFor, EXPORT_KINDS, IMPORT_KINDS, type ExportKind, type ImportKind } from "@/features/reports/datasets";
import { toCsv, toXlsx } from "@/features/reports/export";
import { DATASET_PERMS, fetchDataset } from "@/features/reports/fetch";
import { resolveRange } from "@/features/reports/range";
import type { Permission } from "@/lib/auth/permissions";

const TEMPLATE_PERMS: Record<ImportKind, Permission[]> = {
  products: ["catalog.write"],
  partners: ["purchasing.write", "sales.write"],
  opening_stock: ["stock.write"],
};

/**
 * GET /[orgSlug]/export/<dataset>?format=csv|xlsx&from&to&days
 * GET /[orgSlug]/export/<import kind>?template=1 → header-only import template.
 */
export async function GET(req: Request, { params }: RouteContext<"/[orgSlug]/export/[dataset]">) {
  const { orgSlug, dataset } = await params;
  const ctx = await getOrgContext(orgSlug);
  const sp = new URL(req.url).searchParams;
  const format = sp.get("format") === "csv" ? "csv" : "xlsx";
  const template = sp.get("template") === "1";

  const isTemplate = template && (IMPORT_KINDS as string[]).includes(dataset);
  if (!isTemplate && !(EXPORT_KINDS as string[]).includes(dataset)) notFound();
  const perms = isTemplate ? TEMPLATE_PERMS[dataset as ImportKind] : DATASET_PERMS[dataset as ExportKind];
  if (!perms.some((p) => ctx.permissions.includes(p))) notFound();

  const t = await getTranslations();
  const timeZone = ctx.org.timezone;
  const range = resolveRange(Object.fromEntries(sp), timeZone);
  const columns = columnsFor(dataset as ExportKind | ImportKind);
  const rows = isTemplate ? [] : await fetchDataset(dataset as ExportKind, ctx.org.id, { ...range, timeZone });
  const labels = { header: (c: { label: string }) => t(`io.col.${c.label}` as never), yes: t("io.yes"), no: t("io.no") };
  const title = t(`io.dataset.${dataset}` as never);
  const stamp = isTemplate ? "sablon" : range.to;
  const filename = `${ctx.org.slug}-${dataset}-${stamp}.${format}`;

  const body = format === "csv"
    ? toCsv(columns, rows, labels, timeZone)
    : await toXlsx(columns, rows, labels, timeZone, title);
  return new Response(body as BodyInit, {
    headers: {
      "Content-Type": format === "csv" ? "text/csv; charset=utf-8" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
