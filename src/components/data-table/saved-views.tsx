"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Bookmark, Trash2, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { createClient } from "@/lib/supabase/client";

type View = { id: string; name: string; query: string; is_shared: boolean; user_id: string };

/** Query string without pagination, sorted so equal filters compare equal. */
function normalizedQuery(params: URLSearchParams) {
  const next = new URLSearchParams(params);
  next.delete("page");
  next.sort();
  return next.toString();
}

/** Save / apply named filter sets for the current list page (RLS: own views + org-shared views). */
export function SavedViews() {
  const t = useTranslations("views");
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [, orgSlug = "", ...rest] = pathname.split("/");
  const tableKey = rest.join("/") || "home";
  const [ctx, setCtx] = useState<{ orgId: string; userId: string } | null>(null);
  const [views, setViews] = useState<View[]>([]);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [shared, setShared] = useState(false);
  const [saving, setSaving] = useState(false);

  const fetchViews = useCallback(async () => {
    const supabase = createClient();
    const [{ data: org }, { data: session }] = await Promise.all([
      supabase.from("organizations").select("id").eq("slug", orgSlug).maybeSingle(),
      supabase.auth.getSession(),
    ]);
    const userId = session.session?.user.id;
    if (!org || !userId) return null;
    const { data } = await supabase
      .from("saved_views").select("id, name, query, is_shared, user_id")
      .eq("org_id", org.id).eq("table_key", tableKey).order("name");
    return { ctx: { orgId: org.id, userId }, views: data ?? [] };
  }, [orgSlug, tableKey]);

  const apply = useCallback((r: Awaited<ReturnType<typeof fetchViews>>) => {
    if (!r) return;
    setCtx(r.ctx);
    setViews(r.views);
  }, []);
  const load = () => void fetchViews().then(apply);

  useEffect(() => {
    let live = true;
    void fetchViews().then((r) => { if (live) apply(r); });
    return () => { live = false; };
  }, [fetchViews, apply]);

  const current = normalizedQuery(params);
  const active = views.find((v) => v.query === current);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ctx || !name.trim()) return;
    setSaving(true);
    const { error } = await createClient().from("saved_views").upsert(
      { org_id: ctx.orgId, user_id: ctx.userId, table_key: tableKey, name: name.trim(), query: current, is_shared: shared },
      { onConflict: "org_id,user_id,table_key,name" },
    );
    setSaving(false);
    if (error) return void toast.error(t("saveError"));
    toast.success(t("saved"));
    setOpen(false);
    setName("");
    setShared(false);
    load();
  };

  const remove = async (id: string) => {
    const { error } = await createClient().from("saved_views").delete().eq("id", id);
    if (error) return void toast.error(t("saveError"));
    setViews((v) => v.filter((x) => x.id !== id));
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className="h-9">
            <Bookmark className="size-4" />
            <span className="max-w-32 truncate">{active?.name ?? t("title")}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel>{t("title")}</DropdownMenuLabel>
          {views.length === 0 && <div className="px-2 py-1.5 text-xs text-muted-foreground">{t("empty")}</div>}
          {views.map((v) => (
            <DropdownMenuItem key={v.id} onSelect={() => router.replace(v.query ? `${pathname}?${v.query}` : pathname)} className="justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1.5">
                {v.is_shared && <Users className="size-3.5 shrink-0 text-muted-foreground" aria-label={t("sharedBadge")} />}
                <span className={`truncate ${v.id === active?.id ? "font-medium text-primary" : ""}`}>{v.name}</span>
              </span>
              {v.user_id === ctx?.userId && (
                <button
                  type="button"
                  aria-label={t("delete", { name: v.name })}
                  className="rounded p-0.5 text-muted-foreground hover:text-destructive"
                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); void remove(v.id); }}
                >
                  <Trash2 className="size-3.5" />
                </button>
              )}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setOpen(true)} disabled={!ctx}>{t("saveCurrent")}</DropdownMenuItem>
          {current && <DropdownMenuItem onSelect={() => router.replace(pathname)}>{t("clear")}</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <form onSubmit={save} className="space-y-4">
            <DialogHeader><DialogTitle>{t("saveCurrent")}</DialogTitle></DialogHeader>
            <div className="grid gap-2">
              <Label htmlFor="view-name">{t("name")}</Label>
              <Input id="view-name" value={name} maxLength={60} required autoFocus onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="flex items-center gap-2">
              <Switch id="view-shared" checked={shared} onCheckedChange={setShared} />
              <Label htmlFor="view-shared">{t("share")}</Label>
            </div>
            <DialogFooter>
              <Button type="submit" disabled={saving || !name.trim()}>{t("save")}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
