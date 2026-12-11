import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { save as saveDialog } from "@tauri-apps/plugin-dialog";
import { askConfirm } from "../lib/appConfirm";
import { getWriteBlockReason } from "../lib/documentGuards";
import { formatAppError } from "../lib/errors";
import { readMarkdownFile, registerAccess, statMarkdownFile, writeMarkdownFile } from "../lib/files";
import { historySaveSnapshot } from "../lib/history";
import { t } from "../lib/i18n";
import { encryptNote, isEncryptedNote } from "../lib/noteCrypto";
import { dirname } from "../lib/paths";
import { pushRecent } from "../lib/storage";
import { reportNonFatal } from "../lib/reportNonFatal";
import { isDirty, type DocTab } from "../lib/tabs";
import type { RecentEntry, SaveSettingsSlice, VaultInfoLike } from "./useDocumentSave.types";

export type { RecentEntry, SaveSettingsSlice, VaultInfoLike } from "./useDocumentSave.types";

type SetTabs = Dispatch<SetStateAction<DocTab[]>>;

/**
 * Save / Save As pipeline extracted from App.tsx.
 * Keeps the serialized write chain and large-file write guards in one place.
 */
export function useDocumentSave(opts: {
  active: DocTab | null | undefined;
  graphOpen: boolean;
  setTabs: SetTabs;
  tabsRef: MutableRefObject<DocTab[]>;
  activeIdRef: MutableRefObject<string | null>;
  /** Read-only view of vault; only `.current?.root` is used. */
  vaultRef: { readonly current: VaultInfoLike | null };
  /** Read-only view of settings history fields. */
  settingsRef: { readonly current: SaveSettingsSlice };
  saveChainRef: MutableRefObject<Promise<unknown>>;
  snoozedDiskRef: MutableRefObject<{ path: string; mtimeMs: number } | null>;
  setStatus: (msg: string) => void;
  setRecent: (recent: RecentEntry[]) => void;
  setGraphEpoch: Dispatch<SetStateAction<number>>;
  patchActive: (patch: Partial<DocTab>) => void;
}) {
  const {
    active,
    graphOpen,
    setTabs,
    tabsRef,
    activeIdRef,
    vaultRef,
    settingsRef,
    saveChainRef,
    snoozedDiskRef,
    setStatus,
    setRecent,
    setGraphEpoch,
    patchActive,
  } = opts;

  const saveFile = useCallback(
    async (targetTab?: DocTab, isAutosave = false) => {
      const tabToSave =
        targetTab ??
        (activeIdRef.current
          ? tabsRef.current.find((t) => t.id === activeIdRef.current)
          : null) ??
        active;
      if (!tabToSave) return;
      const block = getWriteBlockReason(tabToSave);
      if (block === "truncated") {
        setStatus(t("app.waitHydrateSave"));
        return;
      }
      if (block === "backendBuffer") {
        setStatus(t("app.largeReadOnlySave"));
        return;
      }
      const tabId = tabToSave.id;
      const path = tabToSave.path;
      const enc = (tabToSave.encoding ?? "utf-8").toLowerCase();
      if (enc !== "utf-8" && enc !== "utf8") {
        if (isAutosave) return;
        const ok = await askConfirm(t("app.confirmReencode", { enc: tabToSave.encoding ?? "" }), {
          title: "Markelle",
          kind: "warning",
        });
        if (!ok) return;
      }

      const run = async () => {
        const tab = tabsRef.current.find((t) => t.id === tabId);
        if (!tab || tab.path !== path || tab.truncated || tab.backendBuffer) return;
        const knownMtime = tab.diskMtimeMs ?? 0;
        try {
          if (knownMtime > 0) {
            try {
              const st = await statMarkdownFile(path);
              if (st.mtimeMs > knownMtime + 2) {
                const ok = await askConfirm(t("app.confirmDiskOverwrite"), {
                  title: "Markelle",
                  kind: "warning",
                });
                if (!ok) {
                  setStatus(t("app.cancelledSaveDiskChanged"));
                  return;
                }
              }
            } catch {
              /* missing file — proceed to write */
            }
          }
          const latest = tabsRef.current.find((t) => t.id === tabId);
          if (!latest || latest.path !== path || latest.truncated || latest.backendBuffer) return;

          let toSave = latest.content;
          if (latest.cryptoPassphrase) {
            if (isEncryptedNote(latest.content)) {
              toSave = latest.content;
            } else {
              toSave = await encryptNote(latest.content, latest.cryptoPassphrase);
            }
          }
          const st = await writeMarkdownFile(path, toSave);
          setTabs((prev) =>
            prev.map((t) =>
              t.id === tabId && t.path === path
                ? {
                    ...t,
                    savedContent: latest.content,
                    truncated: false,
                    encoding: "utf-8",
                    size: st.size,
                    diskMtimeMs: st.mtimeMs,
                  }
                : t,
            ),
          );
          snoozedDiskRef.current = null;
          setStatus(t("app.saved"));
          if (graphOpen) setGraphEpoch((n) => n + 1);
          const v = vaultRef.current;
          const s = settingsRef.current;
          if (v && s.historyEnabled && !(latest.backendBuffer || latest.large)) {
            if (!(latest.cryptoPassphrase || isEncryptedNote(toSave))) {
              void historySaveSnapshot(
                v.root,
                path,
                latest.content,
                s.historyMaxVersions,
              ).catch((err) => reportNonFatal("historySaveSnapshot", err));
            }
          }
        } catch (err) {
          setStatus(formatAppError(err));
        }
      };

      const queued = saveChainRef.current.then(run, run);
      saveChainRef.current = queued.then(
        () => undefined,
        () => undefined,
      );
      await queued;
    },
    [
      active,
      graphOpen,
      activeIdRef,
      tabsRef,
      setTabs,
      setStatus,
      setGraphEpoch,
      snoozedDiskRef,
      saveChainRef,
      vaultRef,
      settingsRef,
    ],
  );

  const saveAs = useCallback(async () => {
    if (!active) return;
    const block = getWriteBlockReason(active);
    if (block === "truncated") {
      setStatus(t("app.waitHydrateSaveAs"));
      return;
    }
    if (block === "backendBuffer") {
      setStatus(t("app.largeReadOnlySave"));
      return;
    }
    const target = await saveDialog({
      filters: [{ name: "Markdown", extensions: ["md"] }],
      defaultPath: active.name,
    });
    if (!target) return;
    try {
      await registerAccess([target]);
      const existingOther = tabsRef.current.find(
        (t) =>
          t.path.replace(/\\/g, "/").toLowerCase() ===
            target.replace(/\\/g, "/").toLowerCase() && t.id !== active.id,
      );
      if (existingOther) {
        if (isDirty(existingOther)) {
          const ok = await askConfirm(
            t("app.confirmSaveAsClose", { name: existingOther.name }),
            { title: "Markelle", kind: "warning" },
          );
          if (!ok) {
            setStatus(t("app.cancelledSaveAs"));
            return;
          }
        }
        const next = tabsRef.current.filter((t) => t.id !== existingOther.id);
        tabsRef.current = next;
        setTabs(next);
      }
      const latest = tabsRef.current.find((t) => t.id === active.id);
      let toWrite = latest?.content ?? active.content;
      const pass = latest?.cryptoPassphrase ?? active.cryptoPassphrase;
      if (pass && !isEncryptedNote(toWrite)) {
        toWrite = await encryptNote(toWrite, pass);
      }
      await writeMarkdownFile(target, toWrite);
      const opened = await readMarkdownFile(target, true);
      const dir = dirname(opened.path);
      const keepPass = pass && isEncryptedNote(toWrite) ? pass : undefined;
      const editorContent =
        keepPass && isEncryptedNote(opened.content)
          ? latest?.content ?? active.content
          : opened.content;
      patchActive({
        path: opened.path,
        name: opened.name,
        content: editorContent,
        savedContent: editorContent,
        cryptoPassphrase: keepPass,
        baseDir: dir,
        size: opened.size,
        truncated: false,
        encoding: opened.encoding,
        diskMtimeMs: opened.mtimeMs,
      });
      const nextRecent = await pushRecent({ path: opened.path, name: opened.name });
      setRecent(nextRecent);
      snoozedDiskRef.current = null;
      setStatus(t("app.savedAs"));
    } catch (err) {
      setStatus(formatAppError(err));
    }
  }, [active, patchActive, setStatus, setRecent, setTabs, tabsRef, snoozedDiskRef]);

  return { saveFile, saveAs };
}
