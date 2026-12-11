/** Narrow types so useDocumentSave does not import the whole App dependency graph. */

export interface VaultInfoLike {
  root: string;
}

/** Subset of ReaderSettings used by the save pipeline. */
export type SaveSettingsSlice = {
  historyEnabled: boolean;
  historyMaxVersions: number;
};

export interface RecentEntry {
  path: string;
  name: string;
  openedAt: number;
};
