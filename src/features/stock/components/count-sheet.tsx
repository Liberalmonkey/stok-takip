"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck, Plus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { VariantHit } from "@/features/catalog/product-actions";
import { formatQty } from "@/lib/format";
import { addCountLine, countAction, setCountedQty } from "../actions";
import { ConfirmAction } from "./doc-actions";
import { VariantPicker } from "./variant-picker";

export type CountLine = {
  id: string; product_name: string; variant_name: string | null; sku: string; location_code: string;
  lot_no: string | null; snapshot_qty: number; counted_qty: number | null; posted_variance: number | null; uom_code: string;
};

export function CountSheet({ countId, orgId, status, lines, locations, canWrite }: {
  countId: string; orgId: string; status: string; lines: CountLine[];
  locations: { id: string; path: string }[]; canWrite: boolean;
}) {
  const t = useTranslations();
  const router = useRouter();
  const editable = status === "counting" && canWrite;
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(lines.map((l) => [l.id, l.counted_qty == null ? "" : String(l.counted_qty)])));
  const [filter, setFilter] = useState("");
  const [onlyDiff, setOnlyDiff] = useState(false);
  const [adding, setAdding] = useState<VariantHit | null>(null);
  const [addLoc, setAddLoc] = useState(locations[0]?.id ?? "");
  const [addQty, setAddQty] = useState("");
  const [addLot, setAddLot] = useState("");
  const [pending, startTransition] = useTransition();

  const save = async (id: string) => {
    const raw = values[id]?.replace(",", ".").trim() ?? "";
    const line = lines.find((l) => l.id === id);
    const n = raw === "" ? null : Number(raw);
    if (n !== null && !(Number.isFinite(n) && n >= 0)) { toast.error(t("errors.invalid")); return; }
    if ((line?.counted_qty ?? null) === n) return;
    const res = await setCountedQty(id, n);
    if (!res.ok) toast.error(t(res.messageKey as never));
  };

  const counted = lines.filter((l) => (values[l.id] ?? "") !== "").length;
  const visible = useMemo(() => {
    const q = filter.trim().toLocaleLowerCase("tr");
    return lines.filter((l) => {
      if (q && !`${l.product_name} ${l.sku} ${l.location_code} ${l.lot_no ?? ""}`.toLocaleLowerCase("tr").includes(q)) return false;
      if (onlyDiff) {
        const v = values[l.id];
        const variance = status === "posted" ? l.posted_variance ?? 0 : v === "" ? 0 : Number(v.replace(",", ".")) - l.snapshot_qty;
        return variance !== 0;
      }
      return true;
    });
  }, [lines, filter, onlyDiff, values, status]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input className="h-9 max-w-xs" placeholder={t("table.search")} value={filter} onChange={(e) => setFilter(e.target.value)} />
        <Button variant={onlyDiff ? "secondary" : "outline"} size="sm" onClick={() => setOnlyDiff((x) => !x)}>{t("stock.onlyVariance")}</Button>
        <Badge variant="outline" className="tabular-nums">{t("stock.countedOf", { counted, total: lines.length })}</Badge>
        {editable && (
          <div className="ml-auto flex gap-2">
            <ConfirmAction label={t("stock.cancelDoc")} icon={<X className="size-4" />} variant="outline" title={t("stock.cancelCountTitle")}
              description={t("stock.cancelCountHint")} run={() => countAction(countId, "cancel")} successKey="stock.cancelled" />
            <ConfirmAction label={t("stock.postCount")} icon={<CheckCheck className="size-4" />} title={t("stock.postCountTitle")}
              description={t("stock.postCountHint", { counted, total: lines.length })} run={() => countAction(countId, "post")} successKey="stock.posted" />
          </div>
        )}
      </div>

      {editable && (
        <div className="grid grid-cols-12 items-center gap-2 rounded-lg border border-dashed p-2">
          <div className="col-span-12 md:col-span-5"><VariantPicker orgId={orgId} value={adding} onChange={setAdding} /></div>
          <div className="col-span-5 md:col-span-2">
            <Select value={addLoc} onValueChange={setAddLoc}>
              <SelectTrigger className="h-8 w-full" aria-label={t("stock.location")}><SelectValue /></SelectTrigger>
              <SelectContent>{locations.map((l) => <SelectItem key={l.id} value={l.id}>{l.path}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {adding?.tracking === "lot" && (
            <div className="col-span-4 md:col-span-2"><Input className="h-8" placeholder={t("stock.lotNo")} value={addLot} onChange={(e) => setAddLot(e.target.value)} /></div>
          )}
          <div className="col-span-3 md:col-span-1"><Input className="h-8 text-right" inputMode="decimal" placeholder={t("stock.counted")} value={addQty} onChange={(e) => setAddQty(e.target.value)} /></div>
          <div className="col-span-12 md:col-span-2 flex justify-end">
            <Button size="sm" variant="outline" disabled={!adding || pending} onClick={() => startTransition(async () => {
              const qty = addQty.trim() === "" ? undefined : Number(addQty.replace(",", "."));
              const res = await addCountLine(countId, {
                variant_id: adding!.variant_id, location_id: addLoc, counted_qty: qty, lot_no: addLot.trim() || undefined,
              });
              if (!res.ok) { toast.error(t(res.messageKey as never)); return; }
              setAdding(null); setAddQty(""); setAddLot("");
              router.refresh();
            })}>
              <Plus className="size-4" />{t("stock.addToCount")}
            </Button>
          </div>
        </div>
      )}

      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("fields.name")}</TableHead>
              <TableHead className="w-28">{t("stock.location")}</TableHead>
              <TableHead className="w-28">{t("stock.lot")}</TableHead>
              <TableHead className="w-28 text-right">{t("stock.expected")}</TableHead>
              <TableHead className="w-32 text-right">{t("stock.counted")}</TableHead>
              <TableHead className="w-28 text-right">{t("stock.variance")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.length === 0 && <TableRow><TableCell colSpan={6} className="h-24 text-center text-muted-foreground">{t("table.empty")}</TableCell></TableRow>}
            {visible.map((l) => {
              const v = values[l.id] ?? "";
              const variance = status === "posted" ? l.posted_variance : v === "" ? null : Number(v.replace(",", ".")) - l.snapshot_qty;
              return (
                <TableRow key={l.id}>
                  <TableCell>
                    <div className="font-medium">{l.product_name}{l.variant_name ? ` · ${l.variant_name}` : ""}</div>
                    <div className="font-mono text-xs text-muted-foreground">{l.sku}</div>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{l.location_code}</TableCell>
                  <TableCell className="text-xs">{l.lot_no}</TableCell>
                  <TableCell className="text-right tabular-nums text-muted-foreground">{formatQty(l.snapshot_qty, 4)} <span className="text-xs">{l.uom_code}</span></TableCell>
                  <TableCell className="text-right">
                    {editable ? (
                      <Input
                        className="h-8 text-right tabular-nums" inputMode="decimal" aria-label={t("stock.counted")}
                        value={v}
                        onChange={(e) => setValues((s) => ({ ...s, [l.id]: e.target.value }))}
                        onBlur={() => void save(l.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            const inputs = [...document.querySelectorAll<HTMLInputElement>("input[data-count-input]")];
                            const i = inputs.indexOf(e.currentTarget);
                            inputs[i + 1]?.focus();
                            inputs[i + 1]?.select();
                          }
                        }}
                        data-count-input
                      />
                    ) : (
                      <span className="tabular-nums">{l.counted_qty == null ? "—" : formatQty(l.counted_qty, 4)}</span>
                    )}
                  </TableCell>
                  <TableCell className={`text-right tabular-nums font-medium ${variance == null || variance === 0 ? "text-muted-foreground" : variance > 0 ? "text-success" : "text-destructive"}`}>
                    {variance == null ? "—" : `${variance > 0 ? "+" : ""}${formatQty(variance, 4)}`}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
