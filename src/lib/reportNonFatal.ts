/**
 * Best-effort sink for non-fatal failures (history write, revoke ACL, clipboard…).
 * Keeps the status bar free of noise while preserving a console trail for debug.
 */

export function reportNonFatal(scope: string, err: unknown): void {
  const detail =
    err instanceof Error ? err.message : typeof err === "string" ? err : String(err);
  // eslint-disable-next-line no-console
  console.warn(`[markelle:${scope}]`, detail || err);
}
