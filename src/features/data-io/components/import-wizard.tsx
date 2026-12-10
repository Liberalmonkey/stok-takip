"use client";

import { useRef, useState, useTransition } from "react";
import { CheckCircle2, Download, FileUp, Loader2, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { IO_COLUMNS, type ImportKind } from "@/features/reports/datasets";
import { runImport, type ImportResult } from "../actions";
import { mapHeaders, normalizeRows, type EnumAliases, type HeaderAliases, type ImportRow, type Mapping } from "../normalize";
import { MAX_FILE_BYTES, readSheet } from "../read-file";

type Problem = { line: number; field: string; code: string };
type State =
  | { step: "idle" }
  | { step: "parsed"; file: string; mapping: Mapping; rows: ImportRow[]; lines: number[]; problems: Problem[]; result?: ImportResult };

const MAX_ROWS = 5000;
const SHOWN_ERRORS = 200;

export function ImportWizard({ orgId, orgSlug, kinds, aliases, enums }: {
  orgId: string; orgSlug: string; kinds: ImportKind[];
  aliases: Record<ImportKind, HeaderAliases>; enums: Record<ImportKind, EnumAliases>;
}) {
  const t = useTranslations("io");
  const tGlobal = useTranslations();
  const [kind, setKind] = useState<ImportKind>(kinds[0]);
  const [state, setState] = useState<State>({ step: "idle" });
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const columns = IO_COLUMNS[kind];
  const colLabel = (key: string) => t(`col.${key}` as never);

  const reset = () => {
    setState({ step: "idle" });
    if (input.current) input.current.value = "";
  };

  const check = (k: ImportKind, rows: ImportRow[], lines: number[], local: Problem[], next: Omit<Extract<State, { step: "parsed" }>, "result" | "problems">) => {
    if (local.length > 0 || next.mapping.missing.length > 0) {
      setState({ ...next, problems: local });
      return;
    }
    start(async () => {
      const res = await runImport({ orgId, kind: k, rows, dryRun: true });
      if (!res.ok || !res.data) {
        toast.error(tGlobal((res.ok ? "common.error" : res.messageKey) as never));
        setState({ ...next, problems: [] });
        return;
      }
      const serverProblems = res.data.errors.map((e) => ({ line: lines[e.row - 1] ?? e.row + 1, field: e.field, code: e.code }));
      setState({ ...next, problems: serverProblems, result: res.data });
    });
  };
  const onFile = async (file: File | undefined, k = kind) => {
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) return toast.error(t("tooLarge"));
    let sheet;
    try {
      sheet = await readSheet(file);
    } catch {
      return toast.error(t("readError"));
    }
    const mapping = mapHeaders(sheet.headers, IO_COLUMNS[k], aliases[k], k);
    const { rows, lines, errors } = normalizeRows(sheet, IO_COLUMNS[k], mapping, enums[k]);
    if (rows.length === 0) return toast.error(t("noRows"));
    if (rows.length > MAX_ROWS) return toast.error(t("tooManyRows", { count: rows.length }));
    check(k, rows, lines, errors, { step: "parsed", file: file.name, mapping, rows, lines });
  };

  const commit = () => {
    if (state.step !== "parsed") return;
    start(async () => {
      const res = await runImport({ orgId, kind, rows: state.rows, dryRun: false });
      if (!res.ok || !res.data) return void toast.error(tGlobal((res.ok ? "common.error" : res.messageKey) as never));
      if (!res.data.ok) {
        setState({ ...state, result: res.data, problems: res.data.errors.map((e) => ({ line: state.lines[e.row - 1] ?? e.row + 1, field: e.field, code: e.code })) });
        return;
      }
      const d = res.data;
      toast.success(kind === "opening_stock"
        ? t("doneStock", { created: d.created, documents: d.documents ?? 0 })
        : t("done", { created: d.created, updated: d.updated }));
      reset();
    });
  };

  const parsed = state.step === "parsed" ? state : null;
  const ready = parsed && parsed.mapping.missing.length === 0 && parsed.problems.length === 0 && parsed.result?.ok;

  return (
    <div className="space-y-4">
      <Tabs value={kind} onValueChange={(v) => { setKind(v as ImportKind); reset(); }}>
        <TabsList>
          {kinds.map((k) => <TabsTrigger key={k} value={k}>{t(`dataset.${k}` as never)}</TabsTrigger>)}
        </TabsList>
      </Tabs>

      <p className="text-sm text-muted-foreground">{t(`help.${kind}` as never)}</p>

      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" size="sm">
          <a href={`/${orgSlug}/export/${kind}?template=1&format=xlsx`} download><Download className="size-4" />{t("template")}</a>
        </Button>
        <span className="text-xs text-muted-foreground">
          {columns.map((c) => colLabel(c.key)).join(" · ")}
        </span>
      </div>

      {!parsed && (
        <label
          className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-card px-6 py-10 text-center text-sm text-muted-foreground transition-colors hover:border-primary/50"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); void onFile(e.dataTransfer.files[0]); }}
        >
          {pending ? <Loader2 className="size-6 animate-spin" /> : <FileUp className="size-6 text-primary" />}
          <span className="font-medium text-foreground">{t("chooseFile")}</span>
          <span>{t("dropHint")}</span>
          <input
            ref={input}
            type="file"
            accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="sr-only"
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
        </label>
      )}

      {parsed && (
        <div className="space-y-4 rounded-lg border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm">
              <span className="font-medium">{parsed.file}</span>
              <span className="text-muted-foreground"> · {t("rows", { count: parsed.rows.length })}</span>
            </div>
            <Button variant="ghost" size="sm" onClick={reset} disabled={pending}>{t("reset")}</Button>
          </div>

          <div className="space-y-1 text-sm">
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-1 text-muted-foreground">{t("matched")}:</span>
              {Object.keys(parsed.mapping.index).map((k) => <Badge key={k} variant="secondary">{colLabel(k)}</Badge>)}
            </div>
            {parsed.mapping.ignored.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-1 text-muted-foreground">{t("ignored")}:</span>
                {parsed.mapping.ignored.map((h) => <Badge key={h} variant="outline">{h}</Badge>)}
              </div>
            )}
          </div>

          {parsed.mapping.missing.length > 0 && (
            <p className="flex items-center gap-2 text-sm text-destructive" role="alert">
              <TriangleAlert className="size-4" />{t("missing", { cols: parsed.mapping.missing.map(colLabel).join(", ") })}
            </p>
          )}

          {pending && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />{t("checking")}</p>}

          {!pending && parsed.problems.length > 0 && (
            <div className="space-y-2">
              <p className="flex items-center gap-2 text-sm text-destructive" role="alert">
                <TriangleAlert className="size-4" />{t("errorsFound", { count: parsed.problems.length })}
              </p>
              <div className="max-h-80 overflow-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-20">{t("line")}</TableHead>
                      <TableHead className="w-48">{t("field")}</TableHead>
                      <TableHead>{t("problem")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {parsed.problems.slice(0, SHOWN_ERRORS).map((p, i) => (
                      <TableRow key={i}>
                        <TableCell className="tabular-nums">{p.line}</TableCell>
                        <TableCell>{colLabel(p.field)}</TableCell>
                        <TableCell>{t(`err.${p.code}` as never)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {parsed.problems.length > SHOWN_ERRORS && <p className="text-xs text-muted-foreground">{t("moreErrors")}</p>}
            </div>
          )}

          {!pending && ready && parsed.result && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="flex items-center gap-2 text-sm text-success">
                <CheckCircle2 className="size-4" />
                {kind === "opening_stock"
                  ? t("checkOkStock", { created: parsed.result.created, documents: parsed.result.documents ?? 0 })
                  : t("checkOk", { created: parsed.result.created, updated: parsed.result.updated })}
              </p>
              <Button onClick={commit} disabled={pending}>{t("confirm")}</Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
