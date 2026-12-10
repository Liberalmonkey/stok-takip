"use client";

import { PackageCheck, Send, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { transferAction } from "../actions";
import { ConfirmAction } from "./doc-actions";

export function TransferActions({ id, status }: { id: string; status: string }) {
  const t = useTranslations("stock");
  if (status === "draft") {
    return (
      <>
        <ConfirmAction label={t("cancelDoc")} icon={<X className="size-4" />} variant="outline" title={t("cancelTransferTitle")}
          description={t("cancelTransferHint")} run={() => transferAction(id, "cancel")} successKey="stock.cancelled" />
        <ConfirmAction label={t("dispatch")} icon={<Send className="size-4" />} title={t("dispatchTitle")}
          description={t("dispatchHint")} run={() => transferAction(id, "dispatch")} successKey="stock.dispatched" />
      </>
    );
  }
  if (status === "in_transit") {
    return (
      <ConfirmAction label={t("receive")} icon={<PackageCheck className="size-4" />} title={t("receiveTitle")}
        description={t("receiveHint")} run={() => transferAction(id, "receive")} successKey="stock.received" />
    );
  }
  return null;
}
