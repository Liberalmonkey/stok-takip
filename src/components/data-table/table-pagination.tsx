"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export function TablePagination({ page, size, total }: { page: number; size: number; total: number }) {
  const t = useTranslations("table");
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const pages = Math.max(1, Math.ceil(total / size));
  const from = total === 0 ? 0 : (page - 1) * size + 1;
  const to = Math.min(total, page * size);

  const go = (p: number) => {
    const next = new URLSearchParams(params);
    next.set("page", String(p));
    router.replace(`${pathname}?${next.toString()}`);
  };

  return (
    <div className="flex items-center justify-between text-sm text-muted-foreground">
      <span>{t("range", { from, to, total })}</span>
      <div className="flex items-center gap-1">
        <Button variant="outline" size="icon" className="size-8" disabled={page <= 1} onClick={() => go(page - 1)} aria-label={t("prev")}>
          <ChevronLeft className="size-4" />
        </Button>
        <span className="px-2">{t("pageOf", { page, pages })}</span>
        <Button variant="outline" size="icon" className="size-8" disabled={page >= pages} onClick={() => go(page + 1)} aria-label={t("next")}>
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}
