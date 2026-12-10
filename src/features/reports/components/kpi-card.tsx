import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function KpiCard({ title, value, hint, icon: Icon, href, tone }: {
  title: string; value: string; hint?: string; icon: LucideIcon; href?: string; tone?: "warning" | "danger" | "success";
}) {
  const body = (
    <Card className={cn("h-full gap-2 py-4 transition-colors", href && "hover:border-primary/40")}>
      <CardHeader className="flex flex-row items-center justify-between px-4">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
        <Icon className={cn("size-4 text-primary", tone === "warning" && "text-warning", tone === "danger" && "text-destructive")} />
      </CardHeader>
      <CardContent className="px-4">
        <div className={cn("font-heading text-2xl font-medium tabular-nums", tone === "danger" && "text-destructive", tone === "success" && "text-success")}>{value}</div>
        {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
  return href ? <Link href={href} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-ring">{body}</Link> : body;
}
