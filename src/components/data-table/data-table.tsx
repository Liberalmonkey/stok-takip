"use client";

import { useMemo, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createColumnHelper, tableFeatures, useTable, type RowData } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

export type DataColumn<T> = {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Server-side sort key; column header becomes clickable when set. */
  sortKey?: string;
  className?: string;
};

const features = tableFeatures({});

type Props<T extends RowData> = {
  columns: DataColumn<T>[];
  data: T[];
  getRowId: (row: T) => string;
  onRowClick?: (row: T) => void;
  emptyText?: string;
};

/** Server-driven table: sorting and paging live in the URL; data arrives pre-sorted. */
export function DataTable<T extends RowData>({ columns, data, getRowId, onRowClick, emptyText }: Props<T>) {
  const t = useTranslations("table");
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const currentSort = params.get("sort");
  const currentDir = params.get("dir") === "desc" ? "desc" : "asc";

  const tableColumns = useMemo(() => {
    const helper = createColumnHelper<typeof features, T>();
    return helper.columns(
      columns.map((c) =>
        helper.display({ id: c.id, header: () => c.header, cell: (info) => c.cell(info.row.original) }),
      ),
    );
  }, [columns]);

  const table = useTable({
    features,
    columns: tableColumns,
    data,
    getRowId: (row: T) => getRowId(row),
  });
  const byId = useMemo(() => new Map(columns.map((c) => [c.id, c])), [columns]);

  const toggleSort = (key: string) => {
    const next = new URLSearchParams(params);
    if (currentSort === key && currentDir === "asc") next.set("dir", "desc");
    else next.set("dir", "asc");
    next.set("sort", key);
    next.delete("page");
    router.replace(`${pathname}?${next.toString()}`);
  };

  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <Table>
        <TableHeader className="bg-muted/50">
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id}>
              {group.headers.map((header) => {
                const spec = byId.get(header.column.id);
                const sortKey = spec?.sortKey;
                const active = sortKey && currentSort === sortKey;
                return (
                  <TableHead key={header.id} className={cn("h-9 text-xs", spec?.className)}>
                    {sortKey ? (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 hover:text-foreground"
                        onClick={() => toggleSort(sortKey)}
                      >
                        <table.FlexRender header={header} />
                        {active ? (
                          currentDir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />
                        ) : (
                          <ArrowUpDown className="size-3 opacity-40" />
                        )}
                      </button>
                    ) : (
                      <table.FlexRender header={header} />
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">
                {emptyText ?? t("empty")}
              </TableCell>
            </TableRow>
          ) : (
            table.getRowModel().rows.map((row) => (
              <TableRow
                key={row.id}
                className={cn("h-9", onRowClick && "cursor-pointer")}
                onClick={onRowClick ? () => onRowClick(row.original) : undefined}
              >
                {row.getAllCells().map((cell) => (
                  <TableCell key={cell.id} className={cn("py-1.5", byId.get(cell.column.id)?.className)}>
                    <table.FlexRender cell={cell} />
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}
