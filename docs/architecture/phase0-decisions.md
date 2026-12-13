# Phase 0 Architecture Decisions & Policies

**Status:** Locked policies for MVP Phase 0 (Step 0.1); open POCs tracked below  
**Base specification:** [Complete Learning Harness - MVP Specification](../../specs/complete_learning_harness_spec.md)  
**Roadmap:** [MVP Roadmap](../../specs/mvp/MVP_ROADMAP.md)

## 1. Core Architectural Invariants

1. **Markdown is the sole source of truth:** All authored user knowledge resides in plain UTF-8 `.md` files inside a user-selected vault folder.
2. **SQLite and caches are disposable derived state:** Deleting the SQLite database or cache directory must never destroy user notes, and the full index must be rebuildable solely from Markdown files.
3. **100% offline & zero accounts:** No MVP operation, startup path, editor action, search, or graph feature requires network connectivity, remote authentication, or AI providers.
4. **Spanish UI (`es`):** All user-visible MVP labels, warnings, errors, and confirmation dialogs use Spanish.
5. **Strict platform isolation:** UI and domain logic never call `@tauri-apps/*` directly; all OS/native access goes through the platform adapter boundary documented in [platform-adapter.md](./platform-adapter.md).

---

## 2. App-State, SQLite & Cache Location Policy

To prevent Syncthing from synchronizing SQLite locks, WAL/SHM journals, or device-specific caches—and to keep the user's vault folder clean and portable—all application metadata lives **outside** the authored Markdown vault in the OS per-device local app data directory (`app_local_data_dir()` in Tauri):

- **Windows:** `%LOCALAPPDATA%\com.completelearningharness.app\`
- **Android:** `<app_internal_files_dir>/` (app-private internal storage)

### Directory Layout

```text
<app_local_data_dir>/
├── config.json                                  # Last opened vault, known vaults list, locale ("es")
└── vaults/
    └── <vault_id>/                              # First 16 hex chars of SHA-256(normalized_vault_path)
        ├── index.sqlite                         # Rebuildable FTS5, notes, tags, links, folders, conflicts
        ├── index.sqlite-wal                     # SQLite WAL journal (device-local)
        ├── index.sqlite-shm                     # SQLite shared memory (device-local)
        ├── state-meta.json                      # Canonical vault path, DB schema version, parser version, last reindex timestamp
        ├── privacy-policy.json                  # Device/vault folder-level confidentiality rules
        ├── cache/                               # Disposable derived caches (e.g., graph layout cache)
        └── conflict-backups/                    # Retained losing copies from resolved Syncthing conflicts
```

### Design Rules

- `<vault_id>` is derived deterministically per device from the normalized canonical vault path (`SHA-256` prefix, 16 hex chars). Different devices may store the synchronized vault at different filesystem paths and therefore maintain independent local state under their own `<vault_id>`.
- The application **must not** write mandatory hidden metadata files or SQLite files into the synced Markdown vault folder.
- Deleting `<app_local_data_dir>/vaults/<vault_id>/index.sqlite*` and `cache/` must leave every Markdown file and attachment untouched; running a full reindex recreates the index from Markdown.

---

## 3. YAML Frontmatter Policy

1. **Optional by default:** YAML frontmatter is strictly optional. Creating or opening a note must never require frontmatter.
2. **Recognized MVP fields:**
   - `title`: `string` (optional override; otherwise derived from first `# Heading` or filename stem)
   - `category`: `string`
   - `tags`: `string[]` (a single scalar string is normalized to a one-element array; non-string items are coerced or ignored with warning)
   - `confidentiality`: `"public" | "private"`
   - `created_at`: ISO-8601 timestamp string (optional; falls back to filesystem creation/birth time if missing)
   - `modified_at`: ISO-8601 timestamp string (optional; falls back to filesystem modification time if missing)
3. **Preservation of unknown keys:** Any user-authored or external YAML keys outside the MVP set (e.g., `aliases`, `author`, custom fields) **must be preserved verbatim** when a note is edited and saved.
4. **Malformed frontmatter handling:**
   - Invalid YAML syntax or unclosed `---` delimiters must **never** prevent opening, editing, saving, or indexing the note body.
   - Emit a visible, non-fatal Spanish warning (e.g., *"El encabezado YAML tiene un formato inválido; se indexará solo el contenido."*).
   - Fall back to filename/H1 title, filesystem timestamps, and folder-level privacy defaults.
5. **Encoding & line-ending discipline:**
   - All `.md` files are read and written as valid UTF-8 plain text **without BOM**.

---

## 4. Syncthing Conflict Detection & Backup Policy

The app treats Syncthing as an external synchronization mechanism and never implements a competing sync protocol or requires Tailscale inside the app.

### 4.1 Conflict File Detection

- Detect standard Syncthing conflict filenames in the vault:
  - Pattern: `<stem>.sync-conflict-<YYYYMMDD>-<HHMMSS>-<DEVICE_ID>.<ext>`
  - Example: `notas-clase.sync-conflict-20261210-103015-ABCDEFG.md`
- Pair each conflict file with its canonical sibling `<stem>.<ext>` in the same folder.
- Record both paths, modification timestamps, and SHA-256 hashes in the SQLite `conflicts` table.

### 4.2 Pre-Save External Modification Check

Before overwriting an open note on save:

1. Compute the current on-disk SHA-256 hash of the target `.md` file.
2. Compare it against the SHA-256 hash recorded when the note was loaded into the editor.
3. If the hashes differ, **never silently overwrite**. Prompt the user in Spanish to inspect the external change, reload, or save a conflict backup.

### 4.3 Losing-Copy Retention & Resolution (FR-44, FR-45, FR-46)

- Before applying a conflict resolution (manual choice or automatic latest-modification-time resolution):
  1. Copy the losing file **byte-for-byte** to:
     `<app_local_data_dir>/vaults/<vault_id>/conflict-backups/<YYYYMMDD-HHMMSS>_<sanitized_relative_path>.conflict-backup.md`
     (where `<sanitized_relative_path>` replaces path separators with `__`).
  2. Atomically write the winning content to the canonical `<stem>.<ext>` path (only if the conflict copy won; if canonical already holds the winner, leave it untouched).
  3. Move the `.sync-conflict-*` file to OS Trash / Recycle Bin where supported (or delete after backup verification on platforms without trash).
  4. Record `resolved_at` and `resolution` in the SQLite `conflicts` table and trigger an incremental reindex of the canonical note.

---

## 5. Folder-Level Public / Private Confidentiality Policy

1. **Resolution precedence:**
   1. Explicit note frontmatter `confidentiality` (`"public"` or `"private"`).
   2. Nearest ancestor folder rule configured in `<app_local_data_dir>/vaults/<vault_id>/privacy-policy.json`.
   3. Default: `"public"`.
2. **Public/private separation mode ("Modo público"):**
   - When enabled, any note whose resolved confidentiality is `"private"` is excluded from folder listings, full-text search results, backlinks, and local/full graphs.
   - Notes remain untouched on disk in the user's vault folder.

---

## 6. Atomic Writes & File Safety Policy (NFR-06, NFR-08, NFR-09, FR-05, FR-06)

1. **Atomic write protocol:**
   - Write UTF-8 bytes to a sibling temporary file in the same directory: `.<filename>.clh-tmp-<uuid>`.
   - Flush and `sync_all()` the file descriptor before closing.
   - Atomically replace the target path (`rename` / platform replace).
   - Clean up temp files on failure; never truncate the target file in place.
2. **Unknown external files:**
   - Non-Markdown files (`.txt`, `.pdf`, images, binaries), Syncthing markers (`.stfolder`, `.stignore`, `.stversions`), and hidden files are never modified, re-encoded, or deleted by the application.
3. **Deletion confirmation & recovery:**
   - Note and folder deletions always require explicit Spanish user confirmation.
   - Deletions invoke the OS Recycle Bin / Trash mechanism where available (`trash` crate on desktop).

---

## 7. Open Phase 0 POC Evaluation Matrix

| Decision Area | Candidates | Target Step | Status | Outcome |
|---|---|---|---|---|
| SQLite + FTS5 on desktop & mobile | `rusqlite` (bundled + FTS5) vs `@tauri-apps/plugin-sql` | Step 0.4 | Desktop verified (Android in Step 0.7) | Selected `rusqlite` (`0.32.1`, `bundled` SQLite `3.46.0` with `ENABLE_FTS5`) + `unicode61 remove_diacritics 2`; migrations & full Markdown rebuild verified |
| Markdown editor & Wikilink preservation | `Milkdown` vs `BlockNote` (+ raw/live fallback) | Step 0.5 | Desktop verified (Mobile IME check in Step 0.7) | Selected `Milkdown` (`@milkdown/kit` `7.25.0`, CommonMark + GFM) + `Unified/Remark` + Raw Markdown fallback; rejected `BlockNote` (lossy Markdown); see [editor-poc-evaluation.md](./editor-poc-evaluation.md) |
| Graph rendering at 3k–5k nodes | `Sigma.js` vs `Cytoscape.js` | Step 0.6 | Desktop verified (Mobile touch check in Step 0.7) | Selected `Sigma.js` (`4.1.0`, WebGL2) + `Graphology` (`0.26.0`); 3k/5k timings recorded in [graph-poc-evaluation.md](./graph-poc-evaluation.md) |
| Mobile target & storage adapter | Tauri 2 Android (physical device via USB/ADB) | Step 0.7 | Pending | — |
