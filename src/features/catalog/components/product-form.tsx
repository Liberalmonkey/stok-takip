"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useFieldArray, useForm, useWatch, type Control } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Save, Sparkles, Trash2, Wand2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Kbd } from "@/components/ui/kbd";
import type { FeatureFlags } from "@/lib/features";
import { detectSymbology, generateInternalEan13, generateSku } from "../barcode";
import { saveProduct } from "../product-actions";
import {
  PRODUCT_TYPES, TRACKING_TYPES, productSchema, type ProductInput, type ProductPayload,
} from "../product-schema";
import type { Option, ProductFormOptions } from "../queries";

const NONE = "__none__";
type Variant = ProductInput["variants"][number];

type Props = {
  orgSlug: string;
  orgId: string;
  features: FeatureFlags;
  options: ProductFormOptions;
  initial?: ProductInput;
  canWrite: boolean;
  /** New products only: pre-fills the first variant's barcode (e.g. from an unknown scan). */
  prefillBarcode?: string;
};

function emptyVariant(isDefault: boolean): Variant {
  return {
    id: "", sku: "", name: "", option_values: {}, cost_price: 0, sale_price: 0,
    reorder_point: 0, reorder_qty: 0, is_default: isDefault, barcodes: [],
  };
}

/** Cartesian product of attribute values → list of option maps. */
function combinations(attrs: { name: string; values: string[] }[]): Record<string, string>[] {
  return attrs.reduce<Record<string, string>[]>(
    (acc, a) => acc.flatMap((combo) => a.values.map((v) => ({ ...combo, [a.name]: v }))),
    [{}],
  );
}

const sameOptions = (a: Record<string, string>, b: Record<string, string>) =>
  Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([k, v]) => b[k] === v);

export function ProductForm({ orgSlug, orgId, features, options, initial, canWrite, prefillBarcode }: Props) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const isEdit = Boolean(initial?.id);

  const form = useForm<ProductInput, unknown, ProductPayload>({
    resolver: zodResolver(productSchema),
    defaultValues: initial ?? {
      id: "", org_id: orgId, name: "", description: "", type: "stocked",
      category_id: null, brand_id: null, base_uom_id: options.defaultUomId ?? "",
      tax_rate_id: options.defaultTaxRateId, tracking: "none", track_expiry: false,
      is_active: true, attributes: [], custom: {},
      variants: [
        prefillBarcode
          ? { ...emptyVariant(true), barcodes: [{ barcode: prefillBarcode, symbology: detectSymbology(prefillBarcode), pack_qty: 1 }] }
          : emptyVariant(true),
      ],
    },
  });
  const { control, register, handleSubmit, setValue, getValues, formState } = form;
  const variants = useFieldArray({ control, name: "variants", keyName: "_key" });
  const attributes = useFieldArray({ control, name: "attributes", keyName: "_key" });
  const [attrText, setAttrText] = useState<string[]>(() => (initial?.attributes ?? []).map((a) => (a.values ?? []).join(", ")));

  const onSubmit = (values: ProductPayload) => {
    startTransition(async () => {
      const res = await saveProduct(values);
      if (!res.ok) {
        toast.error(t(res.messageKey as never));
        return;
      }
      toast.success(t("common.saved"));
      if (!isEdit && res.data) router.replace(`/${orgSlug}/products/${res.data.id}`);
      else router.refresh();
    });
  };

  const submit = handleSubmit(onSubmit, () => toast.error(t("errors.checkForm")));

  // Ctrl/Cmd+S saves.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (canWrite) void submit();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canWrite, submit]);

  const fillSkus = () => {
    const name = getValues("name");
    getValues("variants").forEach((v, i) => {
      if (!v.sku) {
        const suffix = Object.values(v.option_values ?? {}).map((s) => s.slice(0, 3).toUpperCase()).join("-");
        setValue(`variants.${i}.sku`, generateSku(name) + (suffix ? `-${suffix}` : ""), { shouldDirty: true });
      }
    });
  };

  const generateVariants = () => {
    const parsed = (getValues("attributes") ?? []).map((a, i) => ({
      name: a.name.trim(),
      values: (attrText[i] ?? "").split(",").map((v) => v.trim()).filter(Boolean),
    }));
    parsed.forEach((a, i) => setValue(`attributes.${i}.values`, a.values));
    const attrs = parsed.filter((a) => a.name && a.values.length);
    if (!attrs.length) return;
    const current = getValues("variants");
    const next = combinations(attrs).map((opt, i) => {
      const existing = current.find((v) => sameOptions(v.option_values ?? {}, opt));
      return existing ?? { ...emptyVariant(i === 0 && !current.some((v) => v.is_default)), option_values: opt };
    });
    if (!next.some((v) => v.is_default)) next[0].is_default = true;
    variants.replace(next);
    fillSkus();
  };

  const err = formState.errors;
  const disabled = !canWrite;

  return (
    <form onSubmit={submit} className="space-y-4">
      <input type="hidden" {...register("org_id")} />
      <div className="sticky top-14 z-10 -mx-4 flex items-center justify-end gap-2 border-b bg-background/90 px-4 py-2 backdrop-blur md:-mx-6 md:px-6">
        {formState.isDirty && <span className="mr-auto text-xs text-muted-foreground">{t("common.unsaved")}</span>}
        <Button type="button" variant="outline" onClick={() => router.push(`/${orgSlug}/products`)}>
          {t("common.cancel")}
        </Button>
        {canWrite && (
          <Button type="submit" disabled={pending}>
            <Save className="size-4" />
            {t("common.save")}
            <Kbd className="ml-1 bg-primary-foreground/20 text-primary-foreground">Ctrl S</Kbd>
          </Button>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-base">{t("product.general")}</CardTitle></CardHeader>
            <CardContent>
              <FieldGroup>
                <Field data-invalid={!!err.name}>
                  <FieldLabel htmlFor="name">{t("fields.name")}</FieldLabel>
                  <Input id="name" autoFocus={!isEdit} disabled={disabled} {...register("name")} />
                </Field>
                <Field>
                  <FieldLabel htmlFor="description">{t("fields.description")}</FieldLabel>
                  <Textarea id="description" rows={3} disabled={disabled} {...register("description")} />
                </Field>
              </FieldGroup>
            </CardContent>
          </Card>

          {features.variants && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">{t("product.attributes")}</CardTitle>
                {canWrite && (
                  <Button type="button" variant="outline" size="sm" onClick={() => { attributes.append({ name: "", values: [] }); setAttrText((s) => [...s, ""]); }}>
                    <Plus className="size-4" />{t("product.addAttribute")}
                  </Button>
                )}
              </CardHeader>
              <CardContent className="space-y-2">
                {attributes.fields.length === 0 && <p className="text-sm text-muted-foreground">{t("product.attributesHint")}</p>}
                {attributes.fields.map((a, i) => (
                  <div key={a._key} className="grid grid-cols-[160px_1fr_auto] gap-2">
                    <Input placeholder={t("product.attributeName")} disabled={disabled} {...register(`attributes.${i}.name`)} />
                    <Input
                      placeholder={t("product.attributeValues")}
                      value={attrText[i] ?? ""}
                      disabled={disabled}
                      onChange={(e) => setAttrText((s) => s.map((v, j) => (j === i ? e.target.value : v)))}
                    />
                    <Button type="button" variant="ghost" size="icon" disabled={disabled} aria-label={t("common.remove")}
                      onClick={() => { attributes.remove(i); setAttrText((s) => s.filter((_, j) => j !== i)); }}>
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                ))}
                {attributes.fields.length > 0 && canWrite && (
                  <Button type="button" size="sm" variant="secondary" onClick={generateVariants}>
                    <Wand2 className="size-4" />{t("product.generateVariants")}
                  </Button>
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">
                {features.variants ? t("product.variants") : t("product.pricingAndCodes")}
                {features.variants && <Badge variant="secondary" className="ml-2">{variants.fields.length}</Badge>}
              </CardTitle>
              {canWrite && (
                <div className="flex gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={fillSkus}>
                    <Sparkles className="size-4" />{t("product.fillSkus")}
                  </Button>
                  {features.variants && (
                    <Button type="button" variant="outline" size="sm" onClick={() => variants.append(emptyVariant(false))}>
                      <Plus className="size-4" />{t("product.addVariant")}
                    </Button>
                  )}
                </div>
              )}
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className={`w-full text-sm ${features.variants ? "min-w-[900px]" : "min-w-[560px]"}`}>
                <thead className="text-xs text-muted-foreground">
                  <tr className="[&>th]:px-1 [&>th]:pb-2 [&>th]:text-left [&>th]:font-medium">
                    {features.variants && <th>{t("product.variant")}</th>}
                    <th>{t("fields.sku")}</th>
                    <th>{t("fields.barcode")}</th>
                    <th className="w-28">{t("fields.costPrice")}</th>
                    <th className="w-28">{t("fields.salePrice")}</th>
                    <th className="w-24">{t("fields.reorderPoint")}</th>
                    {features.variants && <th className="w-16 text-center">{t("product.default")}</th>}
                    {features.variants && <th className="w-10" />}
                  </tr>
                </thead>
                <tbody>
                  {variants.fields.map((v, i) => (
                    <VariantRow
                      key={v._key}
                      index={i}
                      control={control}
                      register={register}
                      setValue={setValue}
                      showVariant={features.variants}
                      disabled={disabled}
                      canRemove={variants.fields.length > 1}
                      onRemove={() => variants.remove(i)}
                      onDefault={() => getValues("variants").forEach((_, j) => setValue(`variants.${j}.is_default`, j === i, { shouldDirty: true }))}
                      skuError={!!err.variants?.[i]?.sku}
                      barcodeError={!!err.variants?.[i]?.barcodes}
                    />
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          {options.customFields.length > 0 && (
            <Card>
              <CardHeader><CardTitle className="text-base">{t("product.customFields")}</CardTitle></CardHeader>
              <CardContent>
                <FieldGroup className="grid gap-4 md:grid-cols-2">
                  {options.customFields.map((f) => (
                    <CustomFieldInput key={f.id} def={f} control={control} disabled={disabled} />
                  ))}
                </FieldGroup>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-base">{t("product.organization")}</CardTitle></CardHeader>
            <CardContent>
              <FieldGroup>
                <SelectField control={control} name="type" label={t("fields.productType")} disabled={disabled}
                  options={PRODUCT_TYPES.map((p) => ({ value: p, label: t(`productType.${p}`) }))} />
                <SelectField control={control} name="category_id" label={t("fields.category")} nullable disabled={disabled} options={options.categories} />
                <SelectField control={control} name="brand_id" label={t("fields.brand")} nullable disabled={disabled} options={options.brands} />
                <SelectField control={control} name="base_uom_id" label={t("fields.baseUom")} disabled={disabled} options={options.uoms} />
                <SelectField control={control} name="tax_rate_id" label={t("fields.taxRate")} nullable disabled={disabled} options={options.taxRates} />
                <SwitchField control={control} name="is_active" label={t("fields.active")} disabled={disabled} />
              </FieldGroup>
            </CardContent>
          </Card>

          {(features.lots || features.serials || features.expiry) && (
            <Card>
              <CardHeader><CardTitle className="text-base">{t("product.tracking")}</CardTitle></CardHeader>
              <CardContent>
                <FieldGroup>
                  <SelectField control={control} name="tracking" label={t("fields.tracking")} disabled={disabled}
                    options={TRACKING_TYPES.filter((tt) => tt === "none" || (tt === "lot" ? features.lots : features.serials))
                      .map((tt) => ({ value: tt, label: t(`tracking.${tt}`) }))} />
                  {features.expiry && <SwitchField control={control} name="track_expiry" label={t("fields.trackExpiry")} disabled={disabled} />}
                </FieldGroup>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------

function VariantRow({
  index, control, register, setValue, showVariant, disabled, canRemove, onRemove, onDefault, skuError, barcodeError,
}: {
  index: number;
  control: Control<ProductInput, unknown, ProductPayload>;
  register: ReturnType<typeof useForm<ProductInput, unknown, ProductPayload>>["register"];
  setValue: ReturnType<typeof useForm<ProductInput, unknown, ProductPayload>>["setValue"];
  showVariant: boolean; disabled: boolean; canRemove: boolean;
  onRemove: () => void; onDefault: () => void; skuError: boolean; barcodeError: boolean;
}) {
  const t = useTranslations();
  const optionValues = useWatch({ control, name: `variants.${index}.option_values` }) ?? {};
  const barcodes = useWatch({ control, name: `variants.${index}.barcodes` }) ?? [];
  const isDefault = useWatch({ control, name: `variants.${index}.is_default` });
  const primary = barcodes[0]?.barcode ?? "";

  const setPrimary = (code: string) => {
    const rest = barcodes.slice(1);
    const next = code.trim()
      ? [{ barcode: code.trim(), symbology: detectSymbology(code.trim()), pack_qty: 1 }, ...rest]
      : rest;
    setValue(`variants.${index}.barcodes`, next, { shouldDirty: true });
  };

  const cell = "px-1 py-1";
  return (
    <tr className="border-t align-middle">
      {showVariant && (
        <td className={cell}>
          {Object.keys(optionValues).length ? (
            <div className="flex flex-wrap gap-1">
              {Object.entries(optionValues).map(([k, v]) => <Badge key={k} variant="outline">{v}</Badge>)}
            </div>
          ) : (
            <Input className="h-8" placeholder={t("product.variantName")} disabled={disabled} {...register(`variants.${index}.name`)} />
          )}
        </td>
      )}
      <td className={cell}>
        <Input className="h-8 font-mono text-xs" aria-invalid={skuError} disabled={disabled} {...register(`variants.${index}.sku`)} />
      </td>
      <td className={cell}>
        <div className="flex items-center gap-1">
          <Input
            className="h-8 font-mono text-xs"
            value={primary}
            aria-invalid={barcodeError}
            disabled={disabled}
            onChange={(e) => setPrimary(e.target.value)}
          />
          <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0" disabled={disabled}
            title={t("product.generateBarcode")} onClick={() => setPrimary(generateInternalEan13())}>
            <Sparkles className="size-4" />
          </Button>
          {barcodes.length > 1 && <Badge variant="secondary">+{barcodes.length - 1}</Badge>}
        </div>
      </td>
      <td className={cell}><Input className="h-8 text-right" type="number" step="0.01" min="0" disabled={disabled} {...register(`variants.${index}.cost_price`)} /></td>
      <td className={cell}><Input className="h-8 text-right" type="number" step="0.01" min="0" disabled={disabled} {...register(`variants.${index}.sale_price`)} /></td>
      <td className={cell}><Input className="h-8 text-right" type="number" step="any" min="0" disabled={disabled} {...register(`variants.${index}.reorder_point`)} /></td>
      {showVariant && (
        <td className={`${cell} text-center`}>
          <input type="radio" className="size-4 accent-[var(--primary)]" checked={!!isDefault} disabled={disabled} onChange={onDefault} aria-label={t("product.default")} />
        </td>
      )}
      {showVariant && (
        <td className={cell}>
          <Button type="button" variant="ghost" size="icon" className="size-8" disabled={disabled || !canRemove} onClick={onRemove} aria-label={t("common.remove")}>
            <Trash2 className="size-4" />
          </Button>
        </td>
      )}
    </tr>
  );
}

type FieldName = "type" | "category_id" | "brand_id" | "base_uom_id" | "tax_rate_id" | "tracking";

function SelectField({ control, name, label, options, nullable, disabled }: {
  control: Control<ProductInput, unknown, ProductPayload>; name: FieldName; label: string; options: Option[]; nullable?: boolean; disabled?: boolean;
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={`sel-${name}`}>{label}</FieldLabel>
          <Select
            value={field.value ?? (nullable ? NONE : "")}
            onValueChange={(v) => field.onChange(v === NONE ? null : v)}
            disabled={disabled}
          >
            <SelectTrigger id={`sel-${name}`} className="w-full"><SelectValue placeholder="—" /></SelectTrigger>
            <SelectContent>
              {nullable && <SelectItem value={NONE}>—</SelectItem>}
              {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
      )}
    />
  );
}

function SwitchField({ control, name, label, disabled }: {
  control: Control<ProductInput, unknown, ProductPayload>; name: "is_active" | "track_expiry"; label: string; disabled?: boolean;
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Field orientation="horizontal">
          <Switch checked={!!field.value} onCheckedChange={field.onChange} disabled={disabled} id={`sw-${name}`} />
          <FieldLabel htmlFor={`sw-${name}`}>{label}</FieldLabel>
        </Field>
      )}
    />
  );
}

function CustomFieldInput({ def, control, disabled }: {
  def: ProductFormOptions["customFields"][number]; control: Control<ProductInput, unknown, ProductPayload>; disabled?: boolean;
}) {
  const label = def.label.tr ?? def.label.en ?? def.key;
  return (
    <Controller
      control={control}
      name={`custom.${def.key}`}
      rules={{ required: def.required }}
      render={({ field, fieldState }) => {
        const value = field.value as string | number | boolean | string[] | undefined;
        return (
          <Field data-invalid={fieldState.invalid} orientation={def.field_type === "bool" ? "horizontal" : undefined}>
            <FieldLabel>{label}{def.required && " *"}</FieldLabel>
            {def.field_type === "bool" ? (
              <Switch checked={!!value} onCheckedChange={field.onChange} disabled={disabled} />
            ) : def.field_type === "select" ? (
              <Select value={(value as string) ?? ""} onValueChange={field.onChange} disabled={disabled}>
                <SelectTrigger className="w-full"><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent>{def.options.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
              </Select>
            ) : def.field_type === "multiselect" ? (
              <div className="flex flex-wrap gap-1">
                {def.options.map((o) => {
                  const arr = Array.isArray(value) ? value : [];
                  const on = arr.includes(o);
                  return (
                    <Badge key={o} variant={on ? "default" : "outline"} className="cursor-pointer"
                      onClick={() => !disabled && field.onChange(on ? arr.filter((x) => x !== o) : [...arr, o])}>
                      {o}
                    </Badge>
                  );
                })}
              </div>
            ) : (
              <Input
                type={def.field_type === "number" ? "number" : def.field_type === "date" ? "date" : "text"}
                value={(value as string | number | undefined) ?? ""}
                onChange={(e) => field.onChange(def.field_type === "number" ? (e.target.value === "" ? null : Number(e.target.value)) : e.target.value)}
                disabled={disabled}
              />
            )}
            {fieldState.invalid && <FieldDescription className="text-destructive">{label}</FieldDescription>}
          </Field>
        );
      }}
    />
  );
}
