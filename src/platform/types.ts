export type AppRuntime = 'tauri' | 'browser';

export interface ShellInfo {
  appName: string;
  appVersion: string;
  platform: string;
  locale: string;
  offlineOnly: boolean;
  appLocalDataDir: string;
  runtime: AppRuntime;
}

export interface ShellAdapter {
  getShellInfo(): Promise<ShellInfo>;
}

export interface VaultValidationResult {
  valid: boolean;
  canonicalPath: string;
  reason: string | null;
}

export interface VaultEntry {
  relativePath: string;
  name: string;
  kind: 'file' | 'folder';
  extension: string | null;
  isMarkdown: boolean;
  isHidden: boolean;
  size: number;
  modifiedAt: string | null;
}

export interface FileMetadata {
  size: number;
  createdAt: string | null;
  modifiedAt: string | null;
  sha256: string;
}

export interface TextFileReadResult {
  relativePath: string;
  content: string;
  metadata: FileMetadata;
}

export interface TrashResult {
  recoveredByOs: boolean;
  mechanism: 'os-trash' | 'app-state-trash';
  backupPath: string | null;
}

export interface VaultFsAdapter {
  pickVaultFolder(): Promise<string | null>;
  validateVaultPath(
    vaultRoot: string,
    options?: { createIfMissing?: boolean },
  ): Promise<VaultValidationResult>;
  listEntries(
    vaultRoot: string,
    options?: { relativeDir?: string; recursive?: boolean },
  ): Promise<VaultEntry[]>;
  readTextFile(vaultRoot: string, relativePath: string): Promise<TextFileReadResult>;
  writeTextFileAtomic(
    vaultRoot: string,
    relativePath: string,
    content: string,
    expectedSha256?: string,
  ): Promise<FileMetadata>;
  readFileMetadata(vaultRoot: string, relativePath: string): Promise<FileMetadata>;
  createFolder(vaultRoot: string, relativePath: string): Promise<void>;
  renameEntry(
    vaultRoot: string,
    fromRelativePath: string,
    toRelativePath: string,
  ): Promise<void>;
  moveEntry(
    vaultRoot: string,
    fromRelativePath: string,
    toRelativePath: string,
  ): Promise<void>;
  trashEntry(vaultRoot: string, relativePath: string): Promise<TrashResult>;
  exists(vaultRoot: string, relativePath: string): Promise<boolean>;
}

export interface AppStateAdapter {
  getAppStateDir(): Promise<string>;
  getVaultStateDir(vaultRoot: string): Promise<string>;
  readStateJson<T>(vaultRoot: string | null, relativeStatePath: string): Promise<T | null>;
  writeStateJson<T>(
    vaultRoot: string | null,
    relativeStatePath: string,
    data: T,
  ): Promise<void>;
  deleteVaultState(vaultRoot: string): Promise<void>;
  writeConflictBackup(
    vaultRoot: string,
    originalRelativePath: string,
    contentBytes: Uint8Array,
    timestampIso: string,
  ): Promise<string>;
}

export interface PlatformAdapters {
  shell: ShellAdapter;
  vaultFs: VaultFsAdapter;
  appState: AppStateAdapter;
}
