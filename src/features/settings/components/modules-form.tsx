"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { INDUSTRY_PRESETS } from "@/features/orgs/schemas";
import type { FeatureFlags, FeatureKey } from "@/lib/features";
import { updateOrgSettings } from "../actions";

const GROUPS: { key: string; features: FeatureKey[] }[] = [
  { key: "catalog", features: ["variants", "bom", "price_lists"] },
  { key: "inventory", features: ["multi_warehouse", "bins", "lots", "serials", "expiry", "client_owned_stock"] },
  { key: "commerce", features: ["purchasing", "sales", "returns_rma", "invoicing"] },
];

export function ModulesForm({ orgId, preset, features }: { orgId: string; preset: (typeof INDUSTRY_PRESETS)[number]; features: FeatureFlags }) {
  const t = useTranslations();
  const [selected, setSelected] = useState(preset);
  const [flags, setFlags] = useState(features);
  const [busy, setBusy] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const toggle = (key: FeatureKey, on: boolean) => {
    setBusy(key);
    setFlags((f) => ({ ...f, [key]: on }));
    start(async () => {
      const res = await updateOrgSettings({ orgId, features: { [key]: on } });
      if (!res.ok) {
        setFlags((f) => ({ ...f, [key]: !on }));
        toast.error(t(res.messageKey as never));
      }
      setBusy(null);
    });
  };

  const applyPreset = () => start(async () => {
    const res = await updateOrgSettings({ orgId, industry_preset: selected, apply_preset: true });
    if (res.ok) toast.success(t("settings.presetApplied"));
    else toast.error(t(res.messageKey as never));
  });

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="text-base font-medium">{t("settings.preset")}</h2>
        <p className="text-sm text-muted-foreground">{t("settings.presetHint")}</p>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={selected} onValueChange={(v) => setSelected(v as typeof preset)}>
            <SelectTrigger className="w-64" aria-label={t("settings.preset")}><SelectValue /></SelectTrigger>
            <SelectContent>{INDUSTRY_PRESETS.map((p) => <SelectItem key={p} value={p}>{t(`industry.${p}`)}</SelectItem>)}</SelectContent>
          </Select>
          <AlertDialog>
            <AlertDialogTrigger asChild><Button variant="outline" disabled={pending}>{t("settings.applyPreset")}</Button></AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t("settings.applyPresetTitle", { preset: t(`industry.${selected}`) })}</AlertDialogTitle>
                <AlertDialogDescription>{t("settings.applyPresetBody")}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
                <AlertDialogAction onClick={applyPreset}>{t("settings.applyPreset")}</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </section>

      {GROUPS.map((g) => (
        <section key={g.key} className="space-y-2">
          <h2 className="text-base font-medium">{t(`settings.moduleGroup.${g.key}` as never)}</h2>
          <div className="divide-y rounded-lg border bg-card">
            {g.features.map((f) => (
              <div key={f} className="flex items-start justify-between gap-4 px-4 py-3">
                <div className="grid gap-0.5">
                  <Label htmlFor={`feat-${f}`}>{t(`feature.${f}.label`)}</Label>
                  <p className="text-xs text-muted-foreground">{t(`feature.${f}.hint`)}</p>
                </div>
                <Switch id={`feat-${f}`} checked={flags[f]} disabled={busy === f} onCheckedChange={(v) => toggle(f, v)} />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
