"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { createOrganization } from "@/features/orgs/actions";
import { CURRENCIES, INDUSTRY_PRESETS, slugify } from "@/features/orgs/schemas";

export function CreateOrgForm() {
  const t = useTranslations();
  const [state, action, pending] = useActionState(createOrganization, { status: "idle" });
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);

  return (
    <form action={action} className="space-y-4">
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="name">{t("onboarding.orgName")}</FieldLabel>
          <Input
            id="name"
            name="name"
            required
            autoFocus
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (!slugTouched) setSlug(slugify(e.target.value));
            }}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="slug">{t("onboarding.slug")}</FieldLabel>
          <Input
            id="slug"
            name="slug"
            required
            pattern="[a-z0-9][a-z0-9-]{1,46}[a-z0-9]"
            value={slug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(slugify(e.target.value));
            }}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field>
            <FieldLabel>{t("onboarding.industry")}</FieldLabel>
            <Select name="industry" defaultValue="general">
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {INDUSTRY_PRESETS.map((p) => (
                  <SelectItem key={p} value={p}>
                    {t(`industry.${p}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel>{t("onboarding.currency")}</FieldLabel>
            <Select name="currency" defaultValue="TRY">
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CURRENCIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
      </FieldGroup>
      {state.messageKey && (
        <p role="status" className="text-sm text-destructive">
          {t(state.messageKey as never)}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={pending}>
        {t("common.create")}
      </Button>
    </form>
  );
}
