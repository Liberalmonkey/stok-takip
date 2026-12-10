import { Download } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";

/** XLSX / CSV download links for a dataset (current range params passed through). */
export async function ExportMenu({ orgSlug, dataset, params = {} }: { orgSlug: string; dataset: string; params?: Record<string, string> }) {
  const t = await getTranslations("io");
  const href = (format: string) => `/${orgSlug}/export/${dataset}?${new URLSearchParams({ ...params, format })}`;
  return (
    <div className="flex items-center gap-1">
      <Button asChild variant="outline" size="sm">
        <a href={href("xlsx")} download><Download className="size-4" />Excel</a>
      </Button>
      <Button asChild variant="ghost" size="sm">
        <a href={href("csv")} download aria-label={t("downloadCsv")}>CSV</a>
      </Button>
    </div>
  );
}
