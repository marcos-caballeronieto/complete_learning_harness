# Complete Learning Harness - MVP Specification

**Status:** Draft approved for architecture and MVP implementation planning  
**Version:** 1.0  
**Scope:** Personal Knowledge Manager and local-first Markdown vault  
**Primary target:** PC and mobile

## 1. Product vision

Complete Learning Harness is a modular personal knowledge system for learning and organizing information. It combines a Markdown vault, a local knowledge index, links between notes and later AI-assisted learning tools.

The system follows these principles:

- Markdown files are the source of truth.
- The application is local-first and works without network access.
- The user can move or back up the vault by copying its folders.
- SQL is an index/cache, not the primary copy of note content.
- Later modules are isolated from the core vault.
- Common behavior is implemented with simple, deterministic code before AI.
- Existing maintained open-source components should be reused when they reduce complexity.

## 2. User

The product is designed primarily for one person using both PC and mobile. It will not require accounts or remote authentication.

The MVP must support two devices sharing the same vault through Syncthing over Tailscale or another direct network/synchronization setup.

## 3. MVP scope

The MVP contains only the Markdown vault and its link system:

- Create, open, rename and delete notes.
- Organize notes in folders.
- Edit Markdown.
- Insert local file and image links. 
- Create Wikilinks in the form `[[Note title]]`.
- Search note content and metadata.
- Filter by folder, category, tags, confidentiality and date.
- Show backlinks and the local connection graph.
- Show a full graph view.
- Detect and resolve Syncthing conflicts.
- Work without an internet connection.
- Preserve a complete usable copy of the vault.
- Create a folder/sub-vault for documents.

The following capabilities are excluded from the MVP:

- AI chat or tutor functions.
- OpenRouter or Ollama integration.
- Semantic search or RAG.
- Flashcards and active recall.
- Learning graphs and curricula.
- YouTube tutoring.
- Transcription.
- Calendar.
- Project management.
- Habits or objectives.
- Remote authentication.
- End-to-end encryption.

## 4. Recommended architecture

### 4.1 Technology choice

Use Tauri 2 for desktop and mobile, React with TypeScript for the UI, Rust for native file-system operations, and SQLite for the local index.

Tauri is the preferred starting point because it provides a native application shell, a shared codebase for PC and mobile, local-first file access and small packaged clients. The UI and domain logic should remain independent from Tauri APIs so future platforms or a web shell remain possible.

Candidate stack:

| Concern | Choice | Reason |
|---|---|---|
| Desktop/mobile shell | Tauri 2 | Shared native application and direct local file access |
| UI | React + TypeScript | Mature ecosystem and component availability |
| Styling | CSS/Tailwind if needed | Keep styling infrastructure optional in MVP |
| Markdown editor | BlockNote or Milkdown, evaluated with WikiLink support | WYSIWYG editing while retaining Markdown |
| Markdown parsing | Unified/Remark or an equivalent JS parser | Links, frontmatter, headings and AST access |
| Local database | SQLite | Search index, metadata, links and incremental state |
| Full-text search | SQLite FTS5 | Fast local text search without a server |
| Graph view | Cytoscape.js or Sigma.js | Mature graph rendering and interaction |
| YAML metadata | YAML parser with schema validation | Optional frontmatter in the MVP |
| File watching | Tauri/Rust watcher | Detect external changes from Syncthing |

The final editor, graph and Markdown parser should be selected after a short proof of concept that verifies:

1. Wikilinks are editable and preserved in Markdown.
2. Markdown can move between edit and preview modes without corrupting files.
3. Mobile text editing and keyboard behavior are acceptable.
4. SQLite FTS5 and file watching work on all target platforms.

### 4.2 Architecture layers

```text
UI (React)
  -> Application services
  -> Vault repository
       -> Markdown file system
       -> SQLite index
  -> Tauri native commands
```

The Markdown repository owns reading and writing `.md` files. SQLite indexes those files but never becomes the write authority for note content.

All platform-specific behavior must be behind a small adapter. The MVP should not spread Tauri APIs across UI components.

## 5. Vault model

### 5.1 Vault location

The user chooses a vault folder the first time the app starts. The vault is not stored inside application installation files.

A vault can contain:

- Markdown notes.
- Attachments such as images and PDF files.
- Subfolders.
- An application configuration folder containing SQLite and cache files.

The exact metadata/configuration location must be outside the user-authored Markdown content unless frontmatter is explicitly enabled.

### 5.2 Markdown document

A note is a UTF-8 Markdown file with a unique path within the vault.

The MVP may support YAML frontmatter, but frontmatter must not be required for note creation.

Example:

```markdown
---
category: study
tags:
  - italian
  - grammar
confidentiality: private
---

# Present tense

The verb follows [[Verb conjugation]].
```

The parser must tolerate missing or malformed frontmatter. Malformed frontmatter must be reported as a warning and must not prevent editing or indexing the body.

### 5.3 Wikilinks

The MVP supports:

- `[[Note title]]`
- `[[folder/Note title]]`
- `[[Note title|Display text]]`
- Markdown links to local files and images

For a Wikilink to resolve, it must match a note path or title according to documented deterministic rules. Ambiguous titles must present a selection instead of silently choosing one.

## 6. SQLite index

SQLite stores derived, rebuildable data. It must be possible to delete the database and regenerate it from the vault.

### 6.1 Required entities

**notes**

- `id`
- `relative_path`
- `title`
- `body`
- `category`
- `confidentiality`
- `created_at`
- `modified_at`
- `indexed_at`
- `file_hash`

**tags**

- `id`
- `name`

**note_tags**

- `note_id`
- `tag_id`

**links**

- `source_note_id`
- `target_note_id` (nullable if unresolved)
- `target_text`
- `target_path`
- `link_type` (`wikilink`, `markdown`, `embed`)
- `line_number`

**search index**

- FTS5 virtual table for note title and body.

**folders**

- `relative_path`
- `name`
- `parent_path`

**conflicts**

- `original_path`
- `conflict_path`
- `detected_at`
- `resolved_at`
- `resolution`

### 6.2 Index behavior

- Incremental indexing is performed on file creation, modification and deletion.
- A full reindex is available manually.
- A full reindex is performed if the database format or parser version changes.
- External changes are detected before interacting with an open note.
- The database must never overwrite Markdown content.

## 7. Functional requirements

### 7.1 Vault

- FR-01: The user can create and open a vault folder.
- FR-02: The user can create, rename and delete Markdown notes.
- FR-03: The user can create and navigate folders.
- FR-04: The user can move notes between folders.
- FR-05: Deletion requires confirmation and provides recovery from the operating system/recycle mechanism where available.
- FR-06: The application handles unknown external files without modifying them.
- FR-07: The application provides a manual full reindex operation.

### 7.2 Editing

- FR-10: The editor is available on desktop and mobile.
- FR-11: The editor supports WYSIWYG editing with Markdown preservation.
- FR-12: The editor supports Markdown, headings, emphasis, lists, quotes, code blocks and tables.
- FR-13: The editor supports WikiLink completion.
- FR-14: The editor supports direct Markdown links to local files.
- FR-15: Images and PDF files can be referenced by attachments.
- FR-16: The editor warns before closing unsaved content.
- FR-17: Save failures are visible and do not silently discard text.

### 7.3 Search and browsing

- FR-20: Search covers note title and body.
- FR-21: Search supports folder filters.
- FR-22: Search supports category filters.
- FR-23: Search supports tag filters.
- FR-24: Search supports confidentiality filters.
- FR-25: Search supports creation and modification date filters.
- FR-26: Search returns the same notes for subsequent indexing of identical content.
- FR-27: Backlinks are shown for the active note.

### 7.4 Links and graph

- FR-30: The application detects Markdown links and Wikilinks.
- FR-31: Broken links are visible and selectable.
- FR-32: Creating a link does not require AI.
- FR-33: The local graph shows the active note and related notes.
- FR-34: The full graph view renders notes and resolved links.
- FR-35: Graph nodes open their corresponding notes.
- FR-36: Graph filtering supports folder, category and tags.
- FR-37: Large graphs remain responsive for several thousand notes.

### 7.5 Synchronization and conflicts

- FR-40: Syncthing is treated as an external mechanism; the app does not implement a second competing sync protocol in the MVP.
- FR-41: Tailscale is not required by the app itself.
- FR-42: The application detects Syncthing conflict files.
- FR-43: A conflict is shown with original and conflict copies.
- FR-44: The latest modification time wins when the user accepts the automatic resolution.
- FR-45: The losing copy is retained before resolution.
- FR-46: Conflict resolution updates the SQLite index.

### 7.6 Offline operation

- FR-50: All MVP features work offline.
- FR-51: Opening, editing and saving do not depend on network access.
- FR-52: Search and graph generation do not depend on network access.
- FR-53: External synchronization can resume later without data migration.

## 8. Non-functional requirements

- NFR-01: The application must run on desktop and mobile.
- NFR-02: Opening an existing vault must normally complete in under two seconds.
- NFR-03: Text search must return results interactively for several thousand notes.
- NFR-04: Initial indexing of several thousand notes must report progress and remain cancellable.
- NFR-05: The UI must remain responsive during full reindex operations.
- NFR-06: Markdown files must remain valid plain text after every operation.
- NFR-07: A copy of the vault folder is sufficient for basic manual recovery.
- NFR-08: App crashes must not leave a half-written Markdown file.
- NFR-09: Writes must use a temporary file plus atomic replacement where supported.
- NFR-10: SQLite and cache files must be clearly distinguishable from user notes.
- NFR-11: An application update must not require reformatting the vault.
- NFR-12: Personal data remains on the device unless the user explicitly enables a later module.
- NFR-13: The interface is in Spanish for the MVP.
- NFR-14: Dark/light themes are not part of the MVP acceptance scope.

## 9. Privacy and confidentiality

Notes can be marked with a confidentiality value in YAML frontmatter or an indexed folder-level policy.

The MVP privacy model is location-based: public and private areas are folders controlled by the user. The application must prevent accidental indexing or display of private folders when a private/public separation mode is enabled.

The MVP does not require encryption. If encrypted storage is added, it must be isolated behind a documented file format and must not break Syncthing transfer of the unprotected vault structure.

AI providers are excluded from the MVP and all future AI calls must require explicit text or vault context selection.

## 10. Synchronization design

Syncthing is responsible for transport and conflict detection; Tailscale provides private network reachability if required.

The app must not continuously write application metadata into synced user folders. SQLite cache, graph caches and conflict resolutions should live in a documented app state location that can differ between devices.

Each device rebuilds or updates its own SQLite index from the shared Markdown files.

Before editing an externally modified file:

1. Read the latest file hash.
2. Compare it with the indexed hash.
3. Compare it with the in-memory editor state.
4. Reindex or present a merge/conflict choice rather than overwriting silently.

If latest-modification resolution is chosen automatically, the latest file timestamp wins and the old in-memory version is retained in a conflict backup.

## 11. Module boundaries

Each later module will consume Markdown and the local index through a stable service interface.

### Priority roadmap

1. Chat and tutor AI.
2. Active recall and spaced repetition.
3. Language harness, extensible to languages beyond Spanish.
4. General AI learning harness.
5. RAG and knowledge graph integrations.
6. Project management.
7. Habits and objectives.
8. Calendar.

The order is a target, not a commitment to place every module into a release immediately. Each module should have a separate spec and should only start after the previous module is stable.

## 12. Proposed module contracts

### 12.1 AI tutor

- Uses only selected note/context text.
- Supports OpenRouter and Ollama fallback.
- Stores generated output as Markdown or explicit linked draft notes.
- Never writes directly to source notes without confirmation.
- Requires deterministic schemas for structured generated content.

### 12.2 Active recall

- Stores scheduling state in SQLite.
- Keeps cards linkable to source Markdown nodes.
- Supports an FSRS implementation when research and testing are complete.

### 12.3 Language harness

The existing Italian constitution can be used as a domain-specific module specification. The generalized language harness must support Spanish as the UI but allow separate curricula for target languages.

### 12.4 General learning harness

Planned personalities include Socratic tutor, doubts solver, problem creator, organizer, syllabus planner, knowledge checker, examiner, flashcard creator, decision maker and interviewer. These are later product personas, not MVP implementation requirements.

## 13. Testing strategy

- Unit tests for Markdown parsing and Wikilink resolution.
- Unit tests for metadata parsing and malformed frontmatter.
- Unit tests for FTS5 indexing and incremental updates.
- Unit tests for atomic writes and conflict detection.
- UI tests for note creation, editing, navigation and search.
- Mobile tests for editing, attachment navigation and graph interaction.
- Large-vault tests with several thousand notes.
- Recovery test for corrupt SQLite index.
- Sync test with concurrent file edits and conflict files.
- Packaged app test on Windows and at least one mobile target.

## 14. MVP acceptance criteria

The MVP is complete when:

1. A vault can be selected or created on PC and mobile.
2. A Markdown note can be created, renamed, opened and deleted.
3. Notes can be organized into folders.
4. Markdown edits survive reopening the app.
5. The editor supports Wikilinks and local attachments.
6. WikiLinks resolve to notes and show backlinks.
7. The local and full graph views show the expected resolved connections.
8. Search finds note text and supports folder, category, tag, confidentiality and date filters.
9. The app works without internet access.
10. Syncthing conflicts are detected and resolvable.
11. Deleting SQLite state and reindexing recovers search and graph data.
12. Vault Markdown remains plain and portable.
13. The application remains responsive with several thousand notes.
14. No AI provider or account is required to use the product.

## 15. Open architectural decisions

These decisions should be resolved with short prototypes:

1. Tauri mobile support for the target Android/iOS versions.
2. The final Markdown editor and its WikiLink behavior.
3. SQLite plugin support on desktop and mobile.
4. Graph library performance with several thousand nodes.
5. Vault metadata location and frontmatter policy.
6. Conflict UI and retained backup naming.
7. Folder-level public/private policy implementation.

These decisions must not change the Markdown-first, local-first and file-portability requirements.
