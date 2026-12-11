import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { queryVault, searchVault, type QueryHit, type SearchHit } from "../lib/vault";
import { t } from "../lib/i18n";
import { useLocale } from "../hooks/useLocale";
import { EmptyState } from "./ui/EmptyState";

interface Props {
  vaultRoot: string | null;
  onOpenFile: (path: string, line?: number) => void;
}

type HitRow =
  | { kind: "meta"; path: string; name: string }
  | { kind: "content"; path: string; name: string; line: number; preview: string };

/** Structured vault filters use query_vault; plain text uses content search. */
function looksStructured(q: string): boolean {
  return /\b(tag|path|name):/i.test(q);
}

export function QueryPanel({ vaultRoot, onOpenFile }: Props) {
  useLocale();
  const [query, setQuery] = useState("");
  const [pathFilter, setPathFilter] = useState("");
  const [hits, setHits] = useState<HitRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [ran, setRan] = useState(false);
  const [mode, setMode] = useState<"meta" | "content">("content");

  const mountedRef = useRef(true);
  const runIdRef = useRef(0);
  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    [],
  );

  const run = async () => {
    if (!vaultRoot) return;
    const q = query.trim();
    const pathQ = pathFilter.trim();
    if (!q && !pathQ) {
      setHits([]);
      setError("");
      setRan(false);
      return;
    }
    const myRun = ++runIdRef.current;
    const stale = () => !mountedRef.current || myRun !== runIdRef.current;
    setLoading(true);
    setError("");
    setRan(true);
    try {
      const structured = looksStructured(q) || Boolean(pathQ && !q);
      let next: HitRow[] = [];
      if (structured || (!q && pathQ)) {
        const composed = pathQ && !looksStructured(q)
          ? `path:${pathQ}${q ? ` ${q}` : ""}`.trim()
          : pathQ && !/\bpath:/i.test(q)
            ? `${q} path:${pathQ}`.trim()
            : q || `path:${pathQ}`;
        const result: QueryHit[] = await queryVault(vaultRoot, composed);
        if (stale()) return;
        next = result.map((h) => ({ kind: "meta" as const, path: h.path, name: h.name }));
        setMode("meta");
      } else {
        const result: SearchHit[] = await searchVault(vaultRoot, q);
        if (stale()) return;
        const pathNeedle = pathQ.toLowerCase();
        next = result
          .filter((h) => !pathNeedle || h.path.toLowerCase().includes(pathNeedle))
          .map((h) => ({
            kind: "content" as const,
            path: h.path,
            name: h.name,
            line: h.line,
            preview: h.preview,
          }));
        setMode("content");
      }
      setHits(next);
    } catch (err) {
      if (stale()) return;
      setHits([]);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (!stale()) setLoading(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void run();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void run();
    }
  };

  if (!vaultRoot) {
    return (
      <aside className="query-panel panel-shell dock-fill" aria-label={t("panel.query")}>
        <EmptyState>{t("vault.needOpen")}</EmptyState>
      </aside>
    );
  }

  return (
    <aside className="query-panel panel-shell dock-fill" aria-label={t("panel.query")}>
      <form className="query-form" onSubmit={onSubmit}>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={t("query.hint")}
          aria-label={t("panel.query")}
        />
        <input
          type="search"
          value={pathFilter}
          onChange={(e) => setPathFilter(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={t("query.pathFilter")}
          aria-label={t("query.pathFilter")}
          className="query-path-filter"
        />
        <button type="submit" className="btn primary query-run" disabled={loading}>
          {t("query.run")}
        </button>
      </form>
      <p className="query-hint panel-empty quiet">{t("query.hintDetail")}</p>
      {error && <EmptyState>{error}</EmptyState>}
      {loading && (
        <EmptyState quiet busy>
          {t("common.loading")}
        </EmptyState>
      )}
      {!loading && !error && ran && hits.length === 0 && (
        <EmptyState>{t("query.empty")}</EmptyState>
      )}
      {hits.length > 0 && (
        <div className="panel-list-head">
          {mode === "content" ? t("query.contentHits") : t("panel.query")}
          {loading ? ` · ${t("common.loading")}` : ` · ${hits.length}`}
        </div>
      )}
      {hits.map((hit) => (
        <button
          key={hit.kind === "content" ? `${hit.path}:${hit.line}:${hit.preview}` : hit.path}
          type="button"
          className="backlink-item"
          onClick={() =>
            onOpenFile(hit.path, hit.kind === "content" && hit.line > 0 ? hit.line : undefined)
          }
        >
          <span className="backlink-name">
            {hit.name}
            {hit.kind === "content" && hit.line > 0 ? `:${hit.line}` : ""}
          </span>
          <span className="backlink-preview">
            {hit.kind === "content" && hit.preview ? hit.preview : hit.path}
          </span>
        </button>
      ))}
    </aside>
  );
}
