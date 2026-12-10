"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

const ALL = "__all__";

function useSetParam() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return {
    params,
    set: (key: string, value: string | null) => {
      const next = new URLSearchParams(params);
      if (value) next.set(key, value);
      else next.delete(key);
      next.delete("page");
      router.replace(`${pathname}?${next.toString()}`);
    },
  };
}

/** Select bound to a URL search param; "all" clears it. */
export function UrlSelect({ param, options, allLabel, className = "w-44" }: {
  param: string; options: { value: string; label: string }[]; allLabel?: string; className?: string;
}) {
  const { params, set } = useSetParam();
  const current = params.get(param) ?? (allLabel ? ALL : options[0]?.value);
  return (
    <Select value={current} onValueChange={(v) => set(param, v === ALL ? null : v)}>
      <SelectTrigger className={`h-9 ${className}`}><SelectValue /></SelectTrigger>
      <SelectContent>
        {allLabel && <SelectItem value={ALL}>{allLabel}</SelectItem>}
        {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

/** Switch bound to a URL flag param (`?param=1`). */
export function UrlSwitch({ param, label }: { param: string; label: string }) {
  const { params, set } = useSetParam();
  const id = `url-switch-${param}`;
  return (
    <div className="flex items-center gap-2">
      <Switch id={id} checked={params.get(param) === "1"} onCheckedChange={(on) => set(param, on ? "1" : null)} />
      <Label htmlFor={id} className="text-sm text-muted-foreground">{label}</Label>
    </div>
  );
}
