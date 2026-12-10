import { getTranslations } from "next-intl/server";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatDateTime, formatMoney, formatPct, formatQty } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Column, Row } from "../datasets";

const RIGHT = new Set(["qty", "money", "pct", "int", "num"]);
const SUM = new Set(["money"]);
/** Code columns rendered through an i18n enum namespace. */
const ENUMS: Record<string, string> = { movement_type: "movementType", type: "productType", tracking: "tracking" };

/** Read-only table for report datasets; shows `limit` rows and money totals over all rows. */
export async function ReportTable({ columns, rows, currency, limit = 500 }: { columns: Column[]; rows: Row[]; currency: string; limit?: number }) {
  const t = await getTranslations();
  const fmt = (c: Column, v: Row[string]) => {
    if (v === null || v === undefined || v === "") return "—";
    switch (c.type) {
      case "money": return formatMoney(Number(v), currency);
      case "qty": return formatQty(Number(v), 4);
      case "num": return formatQty(Number(v), 2);
      case "int": return formatQty(Number(v));
      case "pct": return formatPct(Number(v));
      case "date": return formatDate(String(v));
      case "datetime": return formatDateTime(String(v));
      case "bool": return v ? t("io.yes") : t("io.no");
      default: return ENUMS[c.key] ? t(`${ENUMS[c.key]}.${v}` as never) : String(v);
    }
  };
  const shown = rows.slice(0, limit);
  const totals = columns.some((c) => SUM.has(c.type));

  return (
    <div className="space-y-2">
      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((c) => (
                <TableHead key={c.key} className={cn(RIGHT.has(c.type) && "text-right", c.type === "code" && "whitespace-nowrap")}>
                  {t(`io.col.${c.label}` as never)}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.length === 0 && (
              <TableRow><TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">{t("table.empty")}</TableCell></TableRow>
            )}
            {shown.map((r, i) => (
              <TableRow key={i}>
                {columns.map((c) => (
                  <TableCell key={c.key} className={cn(
                    RIGHT.has(c.type) && "text-right tabular-nums",
                    c.type === "code" && !ENUMS[c.key] && "font-mono text-xs",
                    c.type === "money" && Number(r[c.key]) < 0 && "text-destructive",
                  )}>
                    {fmt(c, r[c.key])}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
          {totals && rows.length > 0 && (
            <TableFooter>
              <TableRow>
                {columns.map((c, i) => (
                  <TableCell key={c.key} className={cn(RIGHT.has(c.type) && "text-right tabular-nums", "font-medium")}>
                    {SUM.has(c.type) ? formatMoney(rows.reduce((s, r) => s + Number(r[c.key] ?? 0), 0), currency) : i === 0 ? t("reports.total") : ""}
                  </TableCell>
                ))}
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </div>
      {rows.length > limit && <p className="text-xs text-muted-foreground">{t("reports.truncated", { shown: limit, total: rows.length })}</p>}
    </div>
  );
}
