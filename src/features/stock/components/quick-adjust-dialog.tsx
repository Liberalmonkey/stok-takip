"use client";

import { useMemo, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatQty } from "@/lib/format";
import { postStockDocument } from "../actions";
import { ADJUST_REASONS } from "../schemas";
import type { WarehouseOption } from "../queries";

export type QuickAdjustTarget = {
  variantId: string;
  label: string;
  warehouseId: string;
  locationId?: string;
  lotId?: string | null;
  lotNo?: string | null;
  onHand: number;
  uom: string;
};

type Mode = "add" | "remove" | "set";

/** Fast +/−/set adjustment for one variant at one location (Enter submits). */
export function QuickAdjustDialog({ orgId, warehouses, target, onClose }: {
  orgId: string; warehouses: WarehouseOption[]; target: QuickAdjustTarget; onClose: () => void;
}) {
  const t = useTranslations();
  const [pending, startTransition] = useTransition();
  const [mode, setMode] = useState<Mode>("add");
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState<string>("correction");
  const wh = warehouses.find((w) => w.id === target.warehouseId);
  const [locationId, setLocationId] = useState(target.locationId ?? wh?.locations[0]?.id ?? "");
  const idem = useMemo(() => crypto.randomUUID(), []);

  const submit = () => {
    const n = Number(qty.replace(",", "."));
    if (!Number.isFinite(n) || n < 0 || (mode !== "set" && n === 0) || !locationId) {
      toast.error(t("errors.invalid"));
      return;
    }
    startTransition(async () => {
      const res = await postStockDocument({
        org_id: orgId,
        warehouse_id: target.warehouseId,
        kind: "adjustment",
        reason_code: reason,
        idempotency_key: idem,
        lines: [{
          variant_id: target.variantId,
          location_id: locationId,
          qty: mode === "remove" ? -n : n,
          mode: mode === "set" ? "set" : "delta",
          lot_id: target.lotId ?? undefined,
        }],
      });
      if (res.ok) {
        toast.success(t("stock.adjusted"));
        onClose();
      } else toast.error(t(res.messageKey as never));
    });
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-heading">{t("stock.quickAdjust")}</DialogTitle>
          <DialogDescription>
            {target.label}{target.lotNo ? ` · ${t("stock.lot")} ${target.lotNo}` : ""} — {t("stock.onHand")}: {formatQty(target.onHand, 4)} {target.uom}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Tabs value={mode} onValueChange={(v) => setMode(v as Mode)}>
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="add">+ {t("stock.add")}</TabsTrigger>
              <TabsTrigger value="remove">− {t("stock.remove")}</TabsTrigger>
              <TabsTrigger value="set">= {t("stock.setTo")}</TabsTrigger>
            </TabsList>
          </Tabs>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="qa-qty">{t("stock.qty")}</FieldLabel>
              <Input id="qa-qty" autoFocus inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} className="text-lg" />
            </Field>
            {!target.locationId && wh && wh.locations.length > 1 && (
              <Field>
                <FieldLabel htmlFor="qa-loc">{t("stock.location")}</FieldLabel>
                <Select value={locationId} onValueChange={setLocationId}>
                  <SelectTrigger id="qa-loc" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>{wh.locations.map((l) => <SelectItem key={l.id} value={l.id}>{l.path}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
            )}
            <Field>
              <FieldLabel htmlFor="qa-reason">{t("stock.reason")}</FieldLabel>
              <Select value={reason} onValueChange={setReason}>
                <SelectTrigger id="qa-reason" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{ADJUST_REASONS.map((r) => <SelectItem key={r} value={r}>{t(`adjustReason.${r}`)}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
            <Button type="submit" disabled={pending}>{t("common.save")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
