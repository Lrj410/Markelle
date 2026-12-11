import { startTransition, useCallback, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import type { OpenedFile } from "../lib/files";
import {
  formatHydrateStatus,
  hydrateLargeFile,
  listenLargeFileProgress,
} from "../lib/largeFile";
import { formatAppError } from "../lib/errors";
import { reportNonFatal } from "../lib/reportNonFatal";
import { t } from "../lib/i18n";
import type { DocTab } from "../lib/tabs";

type SetTabs = Dispatch<SetStateAction<DocTab[]>>;

/**
 * Owns large-file hydrate listeners / generation tokens so App.tsx does not
 * inline the progress → tab patch machinery.
 */
export function useLargeFileHydration(opts: {
  setTabs: SetTabs;
  tabsRef: MutableRefObject<DocTab[]>;
  activeIdRef: MutableRefObject<string | null>;
  setStatus: (msg: string) => void;
}) {
  const { setTabs, tabsRef, activeIdRef, setStatus } = opts;
  const hydrateGenRef = useRef<Map<string, number>>(new Map());
  const hydrateUnlistenRef = useRef<Map<string, () => void>>(new Map());

  const cancelHydrate = useCallback((tabId: string) => {
    hydrateGenRef.current.set(tabId, (hydrateGenRef.current.get(tabId) ?? 0) + 1);
    const off = hydrateUnlistenRef.current.get(tabId);
    if (off) {
      try {
        off();
      } catch (err) {
        reportNonFatal("hydrate.cancel", err);
      }
      hydrateUnlistenRef.current.delete(tabId);
    }
  }, []);

  const startHydrate = useCallback(
    (tabId: string, opened: OpenedFile) => {
      if (!opened.truncated) return;
      const gen = (hydrateGenRef.current.get(tabId) ?? 0) + 1;
      hydrateGenRef.current.set(tabId, gen);
      const pathKey = opened.path.replace(/\\/g, "/").toLowerCase();

      // Mark as backend-buffered immediately — never grow `content` during hydrate.
      setTabs((prev) => {
        const next = prev.map((t) =>
          t.id === tabId
            ? {
                ...t,
                backendBuffer: true,
                large: true,
                truncated: true,
                hydrateRatio: Math.max(0.01, (opened.bytesRead ?? 0) / Math.max(1, opened.size)),
                largeDirty: false,
              }
            : t,
        );
        tabsRef.current = next;
        return next;
      });

      let unlisten: (() => void) | undefined;
      let lastUiMs = 0;
      let lastPct = -1;
      let lastLineCount = -1;
      let sawReady = false;
      void listenLargeFileProgress((p) => {
        if (hydrateGenRef.current.get(tabId) !== gen) return;
        if (p.path.replace(/\\/g, "/").toLowerCase() !== pathKey) return;
        const pct = p.size > 0 ? Math.floor((p.bytesRead / p.size) * 100) : 0;
        const now = Date.now();
        const readyEdge = Boolean(p.ready) && !sawReady;
        if (p.ready) sawReady = true;
        const meaningful =
          p.done ||
          readyEdge ||
          Boolean(p.error) ||
          pct !== lastPct ||
          (p.lineCount || 0) !== lastLineCount;
        if (!meaningful && now - lastUiMs < 400) return;
        lastUiMs = now;
        lastPct = pct;
        lastLineCount = p.lineCount || 0;
        startTransition(() => {
          setTabs((prev) => {
            const next = prev.map((t) =>
              t.id === tabId
                ? {
                    ...t,
                    bytesRead: p.bytesRead,
                    hydrateRatio: p.size > 0 ? p.bytesRead / p.size : 1,
                    truncated: !p.done,
                    backendBuffer: true,
                    lineCount: p.lineCount || t.lineCount,
                    ...(p.done && !p.error
                      ? { truncated: false, hydrateRatio: 1, largeDirty: false }
                      : {}),
                  }
                : t,
            );
            tabsRef.current = next;
            return next;
          });
          if (activeIdRef.current === tabId) {
            setStatus(formatHydrateStatus(p));
          }
        });
        if (p.done) {
          unlisten?.();
          hydrateUnlistenRef.current.delete(tabId);
          if (p.error) setStatus(formatAppError(p.error, t("app.largeFileLoadFailed")));
        }
      }).then((fn) => {
        unlisten = fn;
        if (hydrateGenRef.current.get(tabId) === gen) {
          hydrateUnlistenRef.current.set(tabId, fn);
        } else {
          fn();
        }
      });

      void hydrateLargeFile(opened.path).catch((err) => {
        unlisten?.();
        hydrateUnlistenRef.current.delete(tabId);
        if (hydrateGenRef.current.get(tabId) !== gen) return;
        setStatus(formatAppError(err, t("app.largeFileLoadFailed")));
        setTabs((prev) => {
          const next = prev.map((t) =>
            t.id === tabId ? { ...t, truncated: true, hydrateRatio: t.hydrateRatio ?? 0 } : t,
          );
          tabsRef.current = next;
          return next;
        });
      });
    },
    [setTabs, tabsRef, activeIdRef, setStatus],
  );

  return { startHydrate, cancelHydrate, hydrateGenRef, hydrateUnlistenRef };
}
