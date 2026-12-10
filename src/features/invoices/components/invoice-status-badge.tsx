"use client";

import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";

const VARIANT: Record<string, "default" | "secondary" | "outline" | "destructive"> = {
  draft: "outline", issued: "default", partially_paid: "default", paid: "secondary", void: "outline",
};

export function InvoiceStatusBadge({ status }: { status: string }) {
  const t = useTranslations();
  return (
    <Badge variant={VARIANT[status] ?? "outline"} className={status === "void" ? "text-muted-foreground line-through" : undefined}>
      {t(`invoiceStatus.${status}` as never)}
    </Badge>
  );
}
