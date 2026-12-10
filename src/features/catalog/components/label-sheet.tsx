"use client";

import { useState } from "react";
import { Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type LabelItem = { key: string; title: string; subtitle: string; price: string; svg: string | null; code: string };

/** Printable label grid. Quantities are per variant; @media print hides the app chrome. */
export function LabelSheet({ items }: { items: LabelItem[] }) {
  const t = useTranslations("product");
  const [qty, setQty] = useState<Record<string, number>>(() => Object.fromEntries(items.map((i) => [i.key, 1])));
  const labels = items.flatMap((i) => Array.from({ length: Math.max(0, Math.min(500, qty[i.key] ?? 0)) }, () => i));

  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-lg border bg-card p-3 print:hidden">
        {items.map((i) => (
          <div key={i.key} className="flex items-center gap-3 text-sm">
            <Input
              type="number" min={0} max={500} className="h-8 w-20"
              value={qty[i.key] ?? 0}
              onChange={(e) => setQty((s) => ({ ...s, [i.key]: Number(e.target.value) }))}
            />
            <span className="font-medium">{i.title}</span>
            <span className="text-muted-foreground">{i.subtitle}</span>
            {!i.svg && <span className="text-destructive">{t("noBarcode")}</span>}
          </div>
        ))}
        <Button size="sm" onClick={() => window.print()}>
          <Printer className="size-4" />{t("print")} ({labels.length})
        </Button>
      </div>
      <div className="label-sheet grid grid-cols-[repeat(auto-fill,minmax(52mm,1fr))] gap-2 print:gap-0">
        {labels.map((l, idx) => (
          <div key={`${l.key}-${idx}`} className="flex h-[30mm] flex-col items-center justify-center overflow-hidden rounded border bg-white p-1 text-black print:rounded-none">
            <div className="w-full truncate text-center text-[9px] font-semibold">{l.title}</div>
            <div className="w-full truncate text-center text-[8px]">{l.subtitle}</div>
            {l.svg ? (
              <div className="h-[16mm] w-full [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: l.svg }} />
            ) : (
              <div className="font-mono text-[10px]">{l.code}</div>
            )}
            <div className="text-[10px] font-bold">{l.price}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
