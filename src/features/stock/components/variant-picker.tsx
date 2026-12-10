"use client";

import { useEffect, useState } from "react";
import { ChevronsUpDown, Package } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { lookupVariants, type VariantHit } from "@/features/catalog/product-actions";
import { cn } from "@/lib/utils";

export function variantLabel(h: Pick<VariantHit, "product_name" | "variant_name" | "sku">) {
  return `${h.product_name}${h.variant_name ? ` · ${h.variant_name}` : ""} (${h.sku})`;
}

/** Async product/variant search (name, SKU, barcode). Exact barcode match auto-selects (scanner friendly). */
export function VariantPicker({ orgId, value, onChange, className, autoFocus, stockableOnly = true }: {
  orgId: string; value: VariantHit | null; onChange: (v: VariantHit) => void; className?: string; autoFocus?: boolean;
  /** Orders also accept services and kits; stock documents do not. */
  stockableOnly?: boolean;
}) {
  const t = useTranslations("stock");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<VariantHit[]>([]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    let cancelled = false;
    const h = setTimeout(async () => {
      const res = (await lookupVariants(orgId, q, 10)).filter((x) => !stockableOnly || x.stockable);
      if (cancelled) return;
      setHits(res);
      const exact = res.find((x) => x.exact);
      if (exact && res.length === 1) {
        onChange(exact);
        setOpen(false);
        setQuery("");
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(h);
    };
  }, [query, orgId, onChange, stockableOnly]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" role="combobox" autoFocus={autoFocus} aria-expanded={open} className={cn("h-8 w-full justify-between font-normal", className)}>
          <span className={cn("truncate", !value && "text-muted-foreground")}>{value ? variantLabel(value) : t("pickProduct")}</span>
          <ChevronsUpDown className="size-4 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[420px] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder={t("searchProduct")}
            value={query}
            onValueChange={(v) => {
              setQuery(v);
              if (v.trim().length < 2) setHits([]);
            }}
          />
          <CommandList>
            <CommandEmpty>{query.trim().length < 2 ? t("typeToSearch") : t("noProduct")}</CommandEmpty>
            {hits.length > 0 && (
              <CommandGroup>
                {hits.map((h) => (
                  <CommandItem
                    key={h.variant_id}
                    value={h.variant_id}
                    onSelect={() => {
                      onChange(h);
                      setOpen(false);
                      setQuery("");
                    }}
                  >
                    <Package />
                    <span className="truncate">{h.product_name}{h.variant_name ? ` · ${h.variant_name}` : ""}</span>
                    <span className="ml-auto font-mono text-xs text-muted-foreground">{h.sku}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
