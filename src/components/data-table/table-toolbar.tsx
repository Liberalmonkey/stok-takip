"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { SavedViews } from "./saved-views";

type Props = { children?: ReactNode; showArchivedToggle?: boolean };

/** Search box (URL `q`, debounced) + optional archived toggle + saved views + action slot. `/` focuses search. */
export function TableToolbar({ children, showArchivedToggle = true }: Props) {
  const t = useTranslations("table");
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [value, setValue] = useState(params.get("q") ?? "");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handle = setTimeout(() => {
      if ((params.get("q") ?? "") === value) return;
      const next = new URLSearchParams(params);
      if (value) next.set("q", value);
      else next.delete("q");
      next.delete("page");
      router.replace(`${pathname}?${next.toString()}`);
    }, 300);
    return () => clearTimeout(handle);
  }, [value, params, pathname, router]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
      if (e.key === "/" && !typing && !target?.isContentEditable) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const archived = params.get("archived") === "1";
  const setArchived = (on: boolean) => {
    const next = new URLSearchParams(params);
    if (on) next.set("archived", "1");
    else next.delete("archived");
    next.delete("page");
    router.replace(`${pathname}?${next.toString()}`);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative w-full max-w-xs">
        <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          ref={inputRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={t("search")}
          className="h-9 pl-8"
        />
      </div>
      {showArchivedToggle && (
        <div className="flex items-center gap-2">
          <Switch id="archived" checked={archived} onCheckedChange={setArchived} />
          <Label htmlFor="archived" className="text-sm text-muted-foreground">
            {t("showArchived")}
          </Label>
        </div>
      )}
      <div className="ml-auto flex items-center gap-2">
        <SavedViews />
        {children}
      </div>
    </div>
  );
}
