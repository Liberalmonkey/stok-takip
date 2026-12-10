"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { updateOrgSettings } from "../actions";

const TIMEZONES = ["Europe/Istanbul", "Europe/Berlin", "Europe/London", "Asia/Baku", "Asia/Dubai", "UTC"];

export function OrgSettingsForm({ orgId, name, timezone, valuation, allowNegative, valuationLocked, canEdit }: {
  orgId: string; name: string; timezone: string; valuation: "weighted_average" | "fifo"; allowNegative: boolean;
  valuationLocked: boolean; canEdit: boolean;
}) {
  const t = useTranslations();
  const [values, setValues] = useState({ name, timezone, valuation_method: valuation, allow_negative_stock: allowNegative });
  const [pending, start] = useTransition();
  const zones = TIMEZONES.includes(timezone) ? TIMEZONES : [timezone, ...TIMEZONES];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const res = await updateOrgSettings({ orgId, ...values });
      if (res.ok) toast.success(t("common.saved"));
      else toast.error(t(res.messageKey as never));
    });
  };

  return (
    <form onSubmit={submit} className="grid max-w-xl gap-5">
      <div className="grid gap-2">
        <Label htmlFor="org-name">{t("onboarding.orgName")}</Label>
        <Input id="org-name" value={values.name} maxLength={120} required disabled={!canEdit}
          onChange={(e) => setValues({ ...values, name: e.target.value })} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="org-tz">{t("settings.timezone")}</Label>
        <Select value={values.timezone} onValueChange={(v) => setValues({ ...values, timezone: v })} disabled={!canEdit}>
          <SelectTrigger id="org-tz" className="w-64"><SelectValue /></SelectTrigger>
          <SelectContent>{zones.map((z) => <SelectItem key={z} value={z}>{z}</SelectItem>)}</SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">{t("settings.timezoneHint")}</p>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="org-val">{t("settings.valuation")}</Label>
        <Select value={values.valuation_method} disabled={!canEdit || valuationLocked}
          onValueChange={(v) => setValues({ ...values, valuation_method: v as typeof valuation })}>
          <SelectTrigger id="org-val" className="w-64"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="weighted_average">{t("settings.valuationMethod.weighted_average")}</SelectItem>
            <SelectItem value="fifo">{t("settings.valuationMethod.fifo")}</SelectItem>
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">{t(valuationLocked ? "settings.valuationLocked" : "settings.valuationHint")}</p>
      </div>
      <div className="flex items-start gap-3">
        <Switch id="org-neg" checked={values.allow_negative_stock} disabled={!canEdit}
          onCheckedChange={(v) => setValues({ ...values, allow_negative_stock: v })} />
        <div className="grid gap-1">
          <Label htmlFor="org-neg">{t("settings.allowNegative")}</Label>
          <p className="text-xs text-muted-foreground">{t("settings.allowNegativeHint")}</p>
        </div>
      </div>
      {canEdit && <div><Button type="submit" disabled={pending}>{t("common.save")}</Button></div>}
    </form>
  );
}
