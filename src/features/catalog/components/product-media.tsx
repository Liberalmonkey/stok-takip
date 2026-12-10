"use client";

import { useRef, useTransition } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/client";
import { addProductMedia, removeProductMedia } from "../product-actions";

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

export function ProductMedia({ orgId, productId, items, canWrite }: {
  orgId: string; productId: string; items: { id: string; url: string | null }[]; canWrite: boolean;
}) {
  const t = useTranslations();
  const input = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();

  const upload = (files: FileList | null) => {
    if (!files?.length) return;
    startTransition(async () => {
      const supabase = createClient();
      for (const file of Array.from(files)) {
        if (!TYPES.includes(file.type) || file.size > MAX_BYTES) {
          toast.error(t("product.imageInvalid"));
          continue;
        }
        const ext = file.type.split("/")[1];
        const path = `${orgId}/${productId}/${crypto.randomUUID()}.${ext}`;
        const { error } = await supabase.storage.from("product-media").upload(path, file, { contentType: file.type });
        if (error) {
          toast.error(t("common.error"));
          continue;
        }
        const res = await addProductMedia(orgId, productId, path);
        if (!res.ok) toast.error(t(res.messageKey as never));
      }
      if (input.current) input.current.value = "";
    });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base">{t("product.images")}</CardTitle>
        {canWrite && (
          <>
            <input ref={input} type="file" accept={TYPES.join(",")} multiple hidden onChange={(e) => upload(e.target.files)} />
            <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => input.current?.click()}>
              <ImagePlus className="size-4" />{t("product.addImage")}
            </Button>
          </>
        )}
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("product.noImages")}</p>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {items.map((m) => (
              <div key={m.id} className="group relative aspect-square overflow-hidden rounded-lg border bg-muted">
                {m.url && (
                  // eslint-disable-next-line @next/next/no-img-element -- signed storage URL
                  <img src={m.url} alt="" className="size-full object-cover" />
                )}
                {canWrite && (
                  <Button
                    type="button" size="icon" variant="secondary"
                    className="absolute top-1 right-1 size-7 opacity-0 group-hover:opacity-100"
                    aria-label={t("common.remove")}
                    onClick={() => startTransition(async () => {
                      const res = await removeProductMedia(m.id);
                      if (!res.ok) toast.error(t(res.messageKey as never));
                    })}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
