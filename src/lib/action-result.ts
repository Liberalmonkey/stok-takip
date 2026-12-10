export type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; messageKey: string };

type PgError = { code?: string; message?: string } | null | undefined;

/** Maps Postgres / PostgREST errors to i18n message keys under "errors". */
export function errorKey(error: PgError): string {
  switch (error?.code) {
    case "23505":
      return "errors.duplicate";
    case "23503":
      return "errors.inUse";
    case "42501":
      return "errors.forbidden";
    case "23514":
      return "errors.invalid";
    case "P0002":
      return "errors.notFound";
    case "ST001":
      return "errors.insufficientStock";
    case "ST002":
      return "errors.tracking";
    case "ST003":
      return "errors.invalidState";
    case "22023":
      return "errors.invalid";
    default:
      return "common.error";
  }
}

export function fail(error: PgError): { ok: false; messageKey: string } {
  if (error) console.error("[action]", error.code, error.message);
  return { ok: false, messageKey: errorKey(error) };
}
