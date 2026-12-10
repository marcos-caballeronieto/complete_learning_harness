# Platform Adapter Boundary

**Status:** Locked boundary contract (Step 0.1); TypeScript & Rust implementations scheduled for Step 0.3  
**Base specification:** [Complete Learning Harness - MVP Specification](../../specs/complete_learning_harness_spec.md) (§4.2)

## 1. Hexagonal Layer Architecture

UI components and domain services must remain completely decoupled from Tauri APIs so that core logic can run identically in Vitest/Node automated tests, on Windows desktop, on Android mobile, or in a future shell.

```text
React UI (Spanish)
  -> Application Services (vault, editor, search, links, graph, conflicts)
  -> Vault Repository (Markdown source-of-truth & SQLite derived state)
  -> Platform Adapter Interfaces (src/platform/types.ts)
       ├── TauriPlatformAdapter (src/platform/tauri/) -> Tauri 2 Rust Commands (Windows / Android)
       └── NodeFsPlatformAdapter (src/platform/node/) -> Node fs/temp dirs (Automated Vitest tests)
```

### Enforcement Rule

- **No `@tauri-apps/*` imports are allowed outside `src/platform/tauri/`.**
- Domain services, parsers, search orchestration, and React components depend strictly on injected or context-provided `PlatformAdapters` interfaces.

---

## 2. TypeScript Interface Contracts (`src/platform/types.ts`)

### 2.1 `VaultFsAdapter`
Owns all direct operations against the user-selected vault folder. Paths inside a vault are normalized forward-slash relative paths (`folder/note.md`) except for `pickVaultFolder` and `validateVaultPath`, which handle OS vault root locations.

- `pickVaultFolder(): Promise<string | null>` — Opens native folder picker (returns `null` if cancelled).
- `validateVaultPath(vaultRoot: string): Promise<VaultValidationResult>` — Verifies the folder exists, is readable/writable, and is not inside app installation directories.
- `listEntries(vaultRoot: string, relativeDir?: string): Promise<VaultEntry[]>` — Lists files and subdirectories deterministically (including unknown files as read-only metadata entries).
- `readTextFile(vaultRoot: string, relativePath: string): Promise<TextFileReadResult>` — Reads UTF-8 text alongside its current `sha256` and `modifiedAt`.
- `writeTextFileAtomic(vaultRoot: string, relativePath: string, content: string, expectedSha256?: string): Promise<FileMetadata>` — Performs atomic write (`temp -> flush/sync_all -> rename`) and rejects if `expectedSha256` mismatches on-disk content.
- `readFileMetadata(vaultRoot: string, relativePath: string): Promise<FileMetadata>` — Returns `size`, `modifiedAt`, `createdAt`, and `sha256`.
- `createFolder(vaultRoot: string, relativePath: string): Promise<void>` — Creates a directory (and parents if needed).
- `renameEntry(vaultRoot: string, fromRelativePath: string, toRelativePath: string): Promise<void>` — Renames a note or folder without altering file contents.
- `moveEntry(vaultRoot: string, fromRelativePath: string, toRelativePath: string): Promise<void>` — Moves a note or folder across folders without altering file contents.
- `trashEntry(vaultRoot: string, relativePath: string): Promise<TrashResult>` — Moves entry to OS Recycle Bin / Trash where supported (fails safely or returns fallback metadata when unavailable).
- `exists(vaultRoot: string, relativePath: string): Promise<boolean>` — Checks entry existence.

### 2.2 `AppStateAdapter`
Owns per-device local app state outside the synced Markdown vault (see [phase0-decisions.md](./phase0-decisions.md) §2).

- `getAppStateDir(): Promise<string>` — Returns `<app_local_data_dir>`.
- `getVaultStateDir(vaultRoot: string): Promise<string>` — Returns `<app_local_data_dir>/vaults/<vault_id>`.
- `readStateJson<T>(vaultRoot: string, relativeStatePath: string): Promise<T | null>` — Reads a JSON state file (`state-meta.json`, `privacy-policy.json`, or root `config.json`).
- `writeStateJson<T>(vaultRoot: string, relativeStatePath: string, data: T): Promise<void>` — Atomically writes a JSON state file.
- `deleteVaultState(vaultRoot: string): Promise<void>` — Deletes disposable SQLite/cache state for a vault without touching Markdown files.
- `writeConflictBackup(vaultRoot: string, originalRelativePath: string, contentBytes: Uint8Array, timestampIso: string): Promise<string>` — Persists a losing Syncthing conflict copy verbatim into `conflict-backups/`.

### 2.3 `IndexAdapter`
Owns derived SQLite + FTS5 operations for a vault (backed by Rust `rusqlite` or selected Step 0.4 engine).

- `openIndex(vaultRoot: string, stateDir: string): Promise<void>` — Opens/initializes `index.sqlite`.
- `runMigrations(): Promise<MigrationResult>` — Applies schema migrations; triggers full reindex signal if schema or parser version changed.
- `upsertNote(record: IndexedNoteInput): Promise<void>` — Upserts note metadata, tags, outgoing links, and FTS5 entry.
- `deleteNote(relativePath: string): Promise<void>` — Removes note and derived link/FTS rows.
- `searchNotes(query: SearchQuery): Promise<SearchResult[]>` — Executes deterministic FTS5 + metadata filter query.
- `rebuildIndex(notes: IndexedNoteInput[], onProgress?: (done: number, total: number) => void, signal?: AbortSignal): Promise<void>` — Rebuilds the derived database cleanly from parsed Markdown.
- `closeIndex(): Promise<void>` — Closes database connection cleanly.

### 2.4 `WatcherAdapter`
Detects external filesystem changes (e.g., Syncthing writes or external text editors) and emits normalized vault events.

- `startWatching(vaultRoot: string): Promise<void>`
- `stopWatching(vaultRoot: string): Promise<void>`
- `subscribe(listener: (events: VaultWatchEvent[]) => void): () => void`

---

## 3. Concrete Implementations

| Adapter | Environment | Purpose |
|---|---|---|
| `TauriPlatformAdapter` | Desktop (Windows) & Mobile (Android) | Bridges `VaultFsAdapter`, `AppStateAdapter`, `IndexAdapter`, and `WatcherAdapter` to Rust Tauri commands (`#[tauri::command]`) |
| `NodeFsPlatformAdapter` | Automated test runner (Vitest) | Implements identical contracts over temporary OS directories (`os.tmpdir()`) so startup, atomic write, conflict, and index rebuild tests run fast and deterministically without a GUI |
