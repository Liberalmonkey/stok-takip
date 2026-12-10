"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { errorKey, type ActionResult } from "@/lib/action-result";
import { createClient } from "@/lib/supabase/server";
import { IMPORT_KINDS, type ImportKind } from "@/features/reports/datasets";

export type ImportError = { row: number; field: string; code: string };
export type ImportResult = { ok: boolean; dry_run: boolean; created: number; updated: number; documents?: number; errors: ImportError[] };

const FN = {
  products: "import_products",
  partners: "import_partners",
  opening_stock: "import_opening_stock",
} as const satisfies Record<ImportKind, string>;

const cell = z.union([z.string().max(2000), z.number(), z.boolean(), z.null()]);
const schema = z.object({
  orgId: z.uuid(),
  kind: z.enum(IMPORT_KINDS as [ImportKind, ...ImportKind[]]),
  rows: z.array(z.record(z.string().max(40), cell)).min(1).max(5000),
  dryRun: z.boolean(),
});

/** Validates (dryRun) or writes rows through the import RPC. All-or-nothing on the server. */
export async function runImport(input: z.input<typeof schema>): Promise<ActionResult<ImportResult>> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, messageKey: "errors.invalid" };
  const { orgId, kind, rows, dryRun } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(FN[kind], { p_org: orgId, p_rows: rows, p_dry_run: dryRun });
  if (error) return { ok: false, messageKey: errorKey(error) };
  const result = data as unknown as ImportResult;
  if (!dryRun && result.ok) revalidatePath("/[orgSlug]", "layout");
  return { ok: true, data: result };
}
