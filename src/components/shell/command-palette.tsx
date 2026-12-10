"use client";

import { useEffect, useState } from "react";
import { Package } from "lucide-react";
import { lookupVariants, type VariantHit } from "@/features/catalog/product-actions";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
} from "@/components/ui/command";
import type { NavGroup } from "./nav-config";
import { NAV_ICONS } from "./nav-icons";

export const OPEN_PALETTE_EVENT = "app:open-command-palette";

export function CommandPalette({ orgSlug, orgId, nav }: { orgSlug: string; orgId: string; nav: NavGroup[] }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<VariantHit[]>([]);
  const router = useRouter();
  const t = useTranslations();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_PALETTE_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_PALETTE_EVENT, onOpen);
    };
  }, []);

  // Debounced catalog search (name / SKU / barcode).
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    let cancelled = false;
    const handle = setTimeout(async () => {
      const res = await lookupVariants(orgId, q, 8);
      if (!cancelled) setHits(res);
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [query, orgId]);

  const go = (path: string) => {
    setOpen(false);
    router.push(`/${orgSlug}${path}`);
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title={t("shell.navigation")}
      description={t("shell.commandPlaceholder")}
    >
      <Command>
      <CommandInput
        placeholder={t("shell.commandPlaceholder")}
        value={query}
        onValueChange={(v) => {
          setQuery(v);
          if (v.trim().length < 2) setHits([]);
        }}
      />
      <CommandList>
        <CommandEmpty>{t("shell.noResults")}</CommandEmpty>
        {hits.length > 0 && (
          <CommandGroup heading={t("nav.products")}>
            {hits.map((h) => (
              <CommandItem
                key={h.variant_id}
                value={`${h.product_name} ${h.sku} ${h.matched_barcode ?? ""} ${query}`}
                onSelect={() => go(`/products/${h.product_id}`)}
              >
                <Package />
                <span className="truncate">{h.product_name}</span>
                <span className="ml-auto font-mono text-xs text-muted-foreground">{h.sku}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {nav.map((group, gi) => (
          <CommandGroup
            key={group.key ?? `g${gi}`}
            heading={group.key ? t(`nav.${group.key}` as never) : t("shell.navigation")}
          >
            {group.items.map((item) => {
              const Icon = NAV_ICONS[item.icon];
              return (
                <CommandItem key={item.key} onSelect={() => go(item.path)}>
                  <Icon />
                  {t(`nav.${item.key}` as never)}
                </CommandItem>
              );
            })}
          </CommandGroup>
        ))}
      </CommandList>
      </Command>
    </CommandDialog>
  );
}
