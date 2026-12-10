import { getTranslations } from "next-intl/server";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/shell/page-header";
import { getOrgContext } from "@/lib/auth/session";
import type { Permission } from "@/lib/auth/permissions";
import { notFound } from "next/navigation";
import { importAliases } from "@/features/data-io/aliases";
import { ImportWizard } from "@/features/data-io/components/import-wizard";
import { ExportMenu } from "@/features/reports/components/export-menu";
import type { ExportKind, ImportKind } from "@/features/reports/datasets";
import { DATASET_PERMS } from "@/features/reports/fetch";

const IMPORT_PERMS: Record<ImportKind, Permission[]> = {
  products: ["catalog.write"],
  partners: ["purchasing.write", "sales.write"],
  opening_stock: ["stock.write"],
};
const EXPORTS: ExportKind[] = ["products", "partners", "stock", "movements"];

export default async function ImportExportPage({ params }: PageProps<"/[orgSlug]/settings/import-export">) {
  const { orgSlug } = await params;
  const ctx = await getOrgContext(orgSlug);
  const has = (perms: Permission[]) => perms.some((p) => ctx.permissions.includes(p));
  const importKinds = (Object.keys(IMPORT_PERMS) as ImportKind[]).filter((k) => has(IMPORT_PERMS[k]));
  const exportKinds = EXPORTS.filter((k) => has(DATASET_PERMS[k]));
  if (importKinds.length === 0 && exportKinds.length === 0) notFound();
  const t = await getTranslations();
  const { aliases, enums } = importAliases();

  return (
    <div className="space-y-6">
      <PageHeader title={t("nav.importExport")} />
      {importKinds.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("io.importTitle")}</CardTitle>
            <CardDescription>{t("io.importHint")}</CardDescription>
          </CardHeader>
          <CardContent>
            <ImportWizard orgId={ctx.org.id} orgSlug={orgSlug} kinds={importKinds} aliases={aliases} enums={enums} />
          </CardContent>
        </Card>
      )}
      {exportKinds.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("io.exportTitle")}</CardTitle>
            <CardDescription>{t("io.exportHint")}</CardDescription>
          </CardHeader>
          <CardContent className="divide-y">
            {exportKinds.map((k) => (
              <div key={k} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                <span className="text-sm font-medium">{t(`io.dataset.${k}`)}</span>
                <ExportMenu orgSlug={orgSlug} dataset={k} params={k === "movements" ? { range: "90" } : {}} />
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
