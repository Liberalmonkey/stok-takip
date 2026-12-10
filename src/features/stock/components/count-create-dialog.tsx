"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createCount } from "../actions";
import type { WarehouseOption } from "../queries";

const ALL = "__all__";

export function CountCreateDialog({ orgSlug, orgId, warehouses, categories }: {
  orgSlug: string; orgId: string; warehouses: WarehouseOption[]; categories: { id: string; path: string }[];
}) {
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [wh, setWh] = useState(warehouses[0]?.id ?? "");
  const [loc, setLoc] = useState(ALL);
  const [cat, setCat] = useState(ALL);
  const [note, setNote] = useState("");
  const locations = warehouses.find((w) => w.id === wh)?.locations ?? [];

  const submit = () => startTransition(async () => {
    const res = await createCount({
      org_id: orgId, warehouse_id: wh,
      location_id: loc === ALL ? undefined : loc,
      category_id: cat === ALL ? undefined : cat,
      note: note || undefined,
    });
    if (!res.ok) { toast.error(t(res.messageKey as never)); return; }
    setOpen(false);
    router.push(`/${orgSlug}/stock/counts/${res.data!.id}`);
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm"><Plus className="size-4" />{t("stock.newCount")}</Button></DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle className="font-heading">{t("stock.newCount")}</DialogTitle></DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="cnt-wh">{t("fields.warehouse")}</FieldLabel>
            <Select value={wh} onValueChange={(v) => { setWh(v); setLoc(ALL); }}>
              <SelectTrigger id="cnt-wh" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{warehouses.map((w) => <SelectItem key={w.id} value={w.id}>{w.code} — {w.name}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor="cnt-loc">{t("stock.location")}</FieldLabel>
            <Select value={loc} onValueChange={setLoc}>
              <SelectTrigger id="cnt-loc" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t("stock.allLocations")}</SelectItem>
                {locations.map((l) => <SelectItem key={l.id} value={l.id}>{l.path}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor="cnt-cat">{t("fields.category")}</FieldLabel>
            <Select value={cat} onValueChange={setCat}>
              <SelectTrigger id="cnt-cat" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t("stock.allCategories")}</SelectItem>
                {categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.path}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor="cnt-note">{t("stock.note")}</FieldLabel>
            <Input id="cnt-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
          </Field>
          <p className="text-xs text-muted-foreground">{t("stock.countHint")}</p>
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
          <Button disabled={pending || !wh} onClick={submit}>{t("stock.startCount")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
