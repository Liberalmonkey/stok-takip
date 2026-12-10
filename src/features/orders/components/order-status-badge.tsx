"use client";

import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type { OrderKind } from "../schemas";

const VARIANT: Record<string, "default" | "secondary" | "outline" | "destructive"> = {
  draft: "outline",
  ordered: "default",
  confirmed: "default",
  partial: "default",
  received: "secondary",
  shipped: "secondary",
  closed: "secondary",
  cancelled: "outline",
};

export function OrderStatusBadge({ kind, status }: { kind: OrderKind; status: string }) {
  const t = useTranslations();
  return (
    <Badge variant={VARIANT[status] ?? "outline"} className={status === "cancelled" ? "text-muted-foreground line-through" : undefined}>
      {t(`${kind === "purchase" ? "poStatus" : "soStatus"}.${status}` as never)}
    </Badge>
  );
}
