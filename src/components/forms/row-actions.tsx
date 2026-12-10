"use client";

import { useTransition } from "react";
import { Archive, ArchiveRestore, MoreHorizontal, Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ActionResult } from "@/lib/action-result";

type Props = {
  onEdit?: () => void;
  archived?: boolean;
  onArchive?: (archive: boolean) => Promise<ActionResult<unknown>>;
};

export function RowActions({ onEdit, archived, onArchive }: Props) {
  const t = useTranslations("common");
  const tAll = useTranslations();
  const [pending, startTransition] = useTransition();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="size-7" aria-label={t("actions")} onClick={(e) => e.stopPropagation()}>
          <MoreHorizontal className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        {onEdit && (
          <DropdownMenuItem onSelect={onEdit}>
            <Pencil className="size-4" />
            {t("edit")}
          </DropdownMenuItem>
        )}
        {onArchive && (
          <DropdownMenuItem
            disabled={pending}
            onSelect={() =>
              startTransition(async () => {
                const res = await onArchive(!archived);
                if (res.ok) toast.success(t("saved"));
                else toast.error(tAll(res.messageKey as never));
              })
            }
          >
            {archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}
            {archived ? t("restore") : t("archive")}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
