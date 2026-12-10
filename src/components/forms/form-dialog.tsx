"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";

export const NONE = "__none__";

export type FieldSpec = {
  name: string;
  label: string;
  type?: "text" | "number" | "select" | "textarea" | "switch";
  options?: { value: string; label: string }[];
  required?: boolean;
  placeholder?: string;
  description?: string;
  step?: string;
  /** For selects: adds an empty "—" option submitted as NONE. */
  nullable?: boolean;
  autoFocus?: boolean;
};

type Props = {
  title: string;
  description?: string;
  fields: FieldSpec[];
  defaults?: Record<string, string | number | boolean | null | undefined>;
  hidden?: Record<string, string>;
  action: (formData: FormData) => Promise<ActionResult<unknown>>;
  trigger?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  submitLabel?: string;
};

/** Generic create/edit dialog for small master-data records. Validation happens in the server action. */
export function FormDialog({
  title, description, fields, defaults = {}, hidden = {}, action, trigger, open, onOpenChange, submitLabel,
}: Props) {
  const t = useTranslations();
  const [innerOpen, setInnerOpen] = useState(false);
  const isOpen = open ?? innerOpen;
  const setOpen = onOpenChange ?? setInnerOpen;
  const [pending, startTransition] = useTransition();

  const submit = (formData: FormData) => {
    startTransition(async () => {
      const res = await action(formData);
      if (res.ok) {
        toast.success(t("common.saved"));
        setOpen(false);
      } else {
        toast.error(t(res.messageKey as never));
      }
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-heading">{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {/* onSubmit (not `action`) so React does not reset the inputs when the server rejects the data. */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(new FormData(e.currentTarget));
          }}
          className="space-y-4"
        >
          {Object.entries(hidden).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <FieldGroup>
            {fields.map((f, i) => {
              const dv = defaults[f.name];
              const id = `fd-${f.name}`;
              return (
                <Field key={f.name} orientation={f.type === "switch" ? "horizontal" : undefined}>
                  <FieldLabel htmlFor={id}>{f.label}</FieldLabel>
                  {f.type === "select" ? (
                    <Select name={f.name} defaultValue={dv == null || dv === "" ? (f.nullable ? NONE : undefined) : String(dv)} required={f.required}>
                      <SelectTrigger id={id} className="w-full">
                        <SelectValue placeholder={f.placeholder ?? "—"} />
                      </SelectTrigger>
                      <SelectContent>
                        {f.nullable && <SelectItem value={NONE}>—</SelectItem>}
                        {f.options?.map((o) => (
                          <SelectItem key={o.value} value={o.value}>
                            {o.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : f.type === "textarea" ? (
                    <Textarea id={id} name={f.name} defaultValue={dv == null ? "" : String(dv)} required={f.required} placeholder={f.placeholder} />
                  ) : f.type === "switch" ? (
                    <Switch id={id} name={f.name} value="on" defaultChecked={Boolean(dv)} />
                  ) : (
                    <Input
                      id={id}
                      name={f.name}
                      type={f.type === "number" ? "number" : "text"}
                      step={f.step}
                      inputMode={f.type === "number" ? "decimal" : undefined}
                      defaultValue={dv == null ? "" : String(dv)}
                      required={f.required}
                      placeholder={f.placeholder}
                      autoFocus={f.autoFocus ?? i === 0}
                    />
                  )}
                  {f.description && <FieldDescription>{f.description}</FieldDescription>}
                </Field>
              );
            })}
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={pending}>
              {submitLabel ?? t("common.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
