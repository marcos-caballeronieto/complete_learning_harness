# Complete Learning Harness - MVP Roadmap

**Base specification:** [Complete Learning Harness - MVP Specification](../complete_learning_harness_spec.md)  
**Scope:** MVP only  
**Goal:** Deliver a local-first Markdown knowledge vault for PC and mobile with notes, folders, search, Wikilinks, backlinks, graphs and Syncthing conflict handling.

This roadmap is derived primarily from specification sections 7, 8 and 14. The fourteenth section is the release gate. No existing implementation status is assumed; all checkboxes must be proved by code or manual testing before they are marked complete.

## 1. MVP definition

The MVP is complete only when every item in section 14 of the specification has been demonstrated.

In scope:

- Desktop and mobile vault access.
- Markdown note and folder operations.
- Markdown editing and attachments.
- Wikilinks, backlinks and graphs.
- Metadata, filtering and full-text search.
- Offline operation.
- Syncthing conflict detection and resolution.
- Portable Markdown and rebuildable SQLite state.
- Spanish UI.

Out of scope:

- AI providers and accounts.
- Semantic search or RAG.
- Flashcards and spaced repetition.
- Learning graphs and curricula.
- YouTube, transcription or calendar features.
- Project management, habits and objectives.
- Remote authentication and encryption.

## 2. Definition of done

A phase is done only when all of the following are true:

- [ ] Every feature checkbox in the phase has a passing automated test or a completed manual test recorded in the project.
- [ ] The relevant functional requirements use FR-xx identifiers in tests or test descriptions.
- [ ] The relevant non-functional requirements have a measured result, not only a statement.
- [ ] No implementation introduces required network access.
- [ ] Markdown remains valid UTF-8 plain text.
- [ ] SQLite remains replaceable and rebuildable.
- [ ] A reviewer can reproduce the result from the repository instructions.
- [ ] Any skipped visual test includes a screenshot or short screen recording with the tested device/state.

## 3. Phase plan

| Phase | Objective | Exit gate |
|---|---|---|
| Phase 0 | Verify architecture and lock the implementation contracts | POCs pass on desktop and one mobile target |
| Phase 1 | Create and manage a portable vault | Complete FR-01 through FR-07 for real files |
| Phase 2 | Provide a reliable Markdown editor | Editing, atomic saves and attachments work on desktop/mobile |
| Phase 3 | Index, search and browse the vault | Search and filters return deterministic results |
| Phase 4 | Resolve Wikilinks and render graphs | Links, backlinks and both graph views work |
| Phase 5 | Detect and resolve synchronization conflicts | Conflict data survives and never overwrites a losing copy |
| Phase 6 | Measure performance and complete hardening | NFRs and section 14 acceptance criteria pass |
| Phase 7 | Package and release MVP | Windows plus one mobile target have reproducible builds |

---

## Phase 0 - Architecture and prototypes

### Objectives

Verify the architecture decisions listed in section 15 before building the complete UI.

#### Features

- [ ] Create a minimal Tauri desktop shell.
- [ ] Create or run the Tauri shell on at least one mobile target.
- [ ] Verify direct vault-folder access through a platform adapter.
- [ ] Verify SQLite FTS5 availability and migrations on target platforms.
- [ ] Compare the candidate Markdown editor against the minimum editor requirements.
- [ ] Verify Wikilinks remain in Markdown edit and preview modes.
- [ ] Verify the graph library renders and interacts with a few thousand nodes.
- [ ] Define the app-state/cache location separately from authored Markdown.
- [ ] Define frontmatter and conflict backup policies.

#### Code verification

- [ ] Automated startup test opens, closes and reopens a known temporary vault.
- [ ] Platform-adapter tests cover all native file operations used by the MVP.
- [ ] Editor POC test writes and reopens representative Markdown structures.
- [ ] FTS5 POC test creates, searches and deletes a test index.
- [ ] Large-node POC test records render and interaction timing.
- [ ] A migration test can delete state and rebuild it from Markdown.

#### Manual verification

- [ ] Open the app on a Windows PC.
- [ ] Open the app on at least one Android/iOS target selected for the MVP.
- [ ] Enter mobile text, insert a Wikilink and reopen the note.
- [ ] Confirm the UI uses Spanish for labels and messages.
- [ ] Record editor, graph and SQLite POC outcomes before implementation continues.

### Exit criteria

- [ ] A final editor, graph library and SQLite approach are selected.
- [ ] Tauri mobile support is confirmed for the selected target.
- [ ] Platform-adapter boundaries are documented and implemented.
- [ ] Open architectural decisions have a written answer or explicit acceptable fallback.
- [ ] No prototype has made SQLite or app metadata a write authority for Markdown.

---

## Phase 1 - Vault and file operations

### Objectives

Implement the portable vault and deterministic note/folder operations.

#### Features

- [ ] FR-01: Select or create a vault folder on startup.
- [ ] FR-02: Create, open, rename and delete Markdown notes.
- [ ] FR-03: Create, rename and navigate folders.
- [ ] FR-04: Move notes between folders.
- [ ] FR-05: Confirm deletion and call the operating-system recovery mechanism where available.
- [ ] FR-06: Ignore unknown external files without modifying them.
- [ ] FR-07: Rebuild the full index manually.
- [ ] Preserve a usable copy of the vault in a normal filesystem folder.

#### Code verification

- [ ] Unit tests cover valid, nested and conflicting note paths.
- [ ] Tests cover note rename and move without Markdown content changes.
- [ ] Tests verify folder creation and navigation for Unicode and spaces.
- [ ] Tests verify deletion confirmation is required and cancelled deletion leaves files unchanged.
- [ ] Tests verify unknown `.txt`, binary and hidden files are not rewritten.
- [ ] Tests verify delete-and-recreate SQLite state followed by reindex.
- [ ] Tests verify vault Markdown uses UTF-8 and remains plain text.
- [ ] Crash or interrupted-write tests leave the previous file intact.

#### Manual verification

- [ ] Create a vault on PC and copy that folder to mobile storage or the synchronized device.
- [ ] Create a note, edit it externally in a plain-text editor and reopen it in the app.
- [ ] Rename and move a note; verify the folder structure changed and Markdown content stayed intact.
- [ ] Delete a note, cancel once, confirm once and check the recycle mechanism or recovery artifact.
- [ ] Place an unknown external file in the vault and verify the app leaves it unchanged.
- [ ] Select Reindex and verify that it reports progress and success.

### Exit criteria

- [ ] FR-01 through FR-07 pass.
- [ ] Vault opening normally completes under two seconds for the prepared test vault.
- [ ] Markdown files are not stored inside application installation folders.
- [ ] Opening, renaming and moving files make no network calls.

---

## Phase 2 - Markdown editing and attachments

### Objectives

Provide reliable desktop/mobile editing with explicit save behavior and portable Markdown.

#### Features

- [ ] FR-10: Provide editing on desktop and mobile.
- [ ] FR-11: Preserve Markdown while offering WYSIWYG editing.
- [ ] FR-12: Support headings, emphasis, lists, quotes, code blocks and tables.
- [ ] FR-13: Support Wikilink completion.
- [ ] FR-14: Support direct Markdown links to local files.
- [ ] FR-15: Link images and PDF attachments.
- [ ] FR-16: Warn before closing unsaved content.
- [ ] FR-17: Show save failures and never silently discard text.
- [ ] NFR-08: Atomic writes prevent half-written Markdown files.
- [ ] NFR-09: Writes use a temporary file and atomic replacement where supported.

#### Code verification

- [ ] Editor tests cover headings, emphasis, lists, quotes, code blocks and tables.
- [ ] Round-trip tests verify Markdown edit/save/reopen for every supported element.
- [ ] Wikilink completion tests include title, path and display-text formats.
- [ ] Local-link tests verify relative paths and attachment paths.
- [ ] Unsaved-change tests cover close, app switch and external-navigation actions.
- [ ] Save-failure injection test keeps in-memory text and displays an error.
- [ ] Crash test plus interrupted-write test verify the previous file remains recoverable.
- [ ] Malformed frontmatter test emits a warning and continues editing/indexing the body.

#### Manual verification

- [ ] Edit a note on PC, close and reopen it; verify all content and formatting survive.
- [ ] Repeat the round trip on mobile.
- [ ] Type `[[` and complete an existing note title.
- [ ] Insert a relative file link and an image link; open both in the app.
- [ ] Add an attachment and reopen it after restarting the app.
- [ ] Attempt navigation with unsaved text and verify the warning.
- [ ] Trigger or simulate a save failure and confirm text is retained visibly.

### Exit criteria

- [ ] FR-10 through FR-17 pass.
- [ ] NFR-08 and NFR-09 pass.
- [ ] A representative Markdown file remains valid plain text after every editor operation.
- [ ] No editor action requires an internet connection or account.

---

## Phase 3 - Metadata, index and search

### Objectives

Create a rebuildable SQLite index and provide complete deterministic browsing/search behavior.

#### Features

- [ ] Implement note, tag, folder and FTS5 entities.
- [ ] FR-20: Search note title and body.
- [ ] FR-21: Filter search by folder.
- [ ] FR-22: Filter search by category.
- [ ] FR-23: Filter search by tags.
- [ ] FR-24: Filter search by confidentiality.
- [ ] FR-25: Filter search by creation/modification date.
- [ ] FR-26: Return stable results for identical indexed content.
- [ ] Incrementally index create, modify and delete operations.
- [ ] Detect external changes before editing an open note.
- [ ] Clearly separate SQLite/cache state from Markdown files.

#### Code verification

- [ ] FTS5 tests cover title-only, body-only and combined matches.
- [ ] Each filter has at least one positive and one negative test.
- [ ] Combined-filter test verifies deterministic AND/OR behavior is documented.
- [ ] File hash tests detect external modification before an overwrite.
- [ ] Create, modify and delete tests update FTS5 and metadata incrementally.
- [ ] Full-reindex test can be cancelled and reports progress.
- [ ] Database-format/parser-version change forces a full reindex.
- [ ] Delete-SQLite test recreates search and metadata data from Markdown.
- [ ] Malformed frontmatter test does not prevent body indexing.

#### Manual verification

- [ ] Search for a title and a unique word in note body.
- [ ] Filter by folder, category, tag, confidentiality and date individually.
- [ ] Combine filters and verify the shown note set.
- [ ] Modify a note externally and verify the app detects it before editing or saving.
- [ ] Delete SQLite state using the documented app-state location and run Reindex.
- [ ] Confirm search works immediately after app restart and in offline mode.

### Exit criteria

- [ ] FR-20 through FR-26 pass.
- [ ] Interactive search remains responsive for the several-thousand-note test vault.
- [ ] Initial indexing reports progress and can be cancelled.
- [ ] SQLite state is clearly distinguishable from authored Markdown.

---

## Phase 4 - Wikilinks, backlinks and graphs

### Objectives

Implement deterministic link resolution and both graph views.

#### Features

- [ ] FR-30: Detect Markdown links and Wikilinks.
- [ ] FR-31: Show broken links and allow navigation to them.
- [ ] FR-32: Create links without AI.
- [ ] FR-33: Show a local graph for the active note and resolved relations.
- [ ] FR-34: Render the full note/link graph.
- [ ] FR-35: Open a note when its graph node is selected.
- [ ] FR-36: Filter graphs by folder, category and tags.
- [ ] FR-37: Keep graphs responsive for several thousand notes.
- [ ] FR-27: Show backlinks for the active note.
- [ ] Ambiguous titles require explicit selection.

#### Code verification

- [ ] Parser tests cover all supported Wikilink formats.
- [ ] Resolution tests cover exact path, title and display-text behavior.
- [ ] Ambiguous-title test returns a selection result, never a silent guess.
- [ ] Broken-link test stores and exposes unresolved target text.
- [ ] Markdown-link and embed tests include local files and images.
- [ ] Backlink tests update after rename, move and target deletion.
- [ ] Graph tests verify resolved and unresolved edge counts.
- [ ] Graph-filter tests cover folder, category and tag combinations.
- [ ] Large-vault graph test measures initial render and interaction latency.

#### Manual verification

- [ ] Create links to an existing note using title and folder/path forms.
- [ ] Create an alias link and verify the display text differs from the target title.
- [ ] Open a broken link and verify the app offers a visible resolution or creation path.
- [ ] Open the active note and verify direct backlinks are listed.
- [ ] Open the local graph and verify only the active note and its expected neighbors appear.
- [ ] Open the full graph, select a node and verify the corresponding note opens.
- [ ] Apply folder, category and tag graph filters; verify the graph changes.

### Exit criteria

- [ ] FR-27 and FR-30 through FR-37 pass.
- [ ] Several-thousand-node graph remains responsive on desktop and the selected mobile target.
- [ ] All ambiguous resolutions require a visible user choice.
- [ ] Broken links remain visible and selectable.

---

## Phase 5 - Synchronization and conflicts

### Objectives

Integrate safely with external Syncthing synchronization without implementing a competing sync protocol.

#### Features

- [ ] FR-40: Treat Syncthing as an external sync mechanism.
- [ ] FR-41: Do not require Tailscale inside the app.
- [ ] FR-42: Detect Syncthing conflict files.
- [ ] FR-43: Display original and conflict copies side by side or through a clear preview.
- [ ] FR-44: Offer latest-modification-time automatic resolution.
- [ ] FR-45: Retain the losing copy before resolution.
- [ ] FR-46: Reindex after conflict resolution.
- [ ] Detect external edits before overwriting an open note.

#### Code verification

- [ ] Conflict-name tests cover the Syncthing conflict naming conventions supported by the target app.
- [ ] Original/conflict pair test records both paths and modification times.
- [ ] Latest-modification test chooses the newer file deterministically.
- [ ] Losing-copy test verifies exact content is retained before replacement.
- [ ] Resolution test deletes or archives the conflict copy according to the documented UI behavior.
- [ ] Reindex test updates links, search and graph after resolution.
- [ ] Concurrent-edit test never silently overwrites external or unsaved content.
- [ ] Conflict metadata test leaves app state outside authored Markdown.

#### Manual verification

- [ ] Create the same note on two synchronized devices and modify both while disconnected.
- [ ] Reconnect devices and wait for Syncthing to create the conflict copy.
- [ ] Open the conflict UI and verify original and conflict content are both visible.
- [ ] Accept latest-modification resolution and reopen the retained copy.
- [ ] Verify the losing copy remains under the documented conflict backup name/location.
- [ ] Verify search, backlinks and graph update after resolution.

### Exit criteria

- [ ] FR-40 through FR-46 pass.
- [ ] External synchronization never requires app migration or account setup.
- [ ] The application does not silently lose unsaved or externally changed text.
- [ ] Syncthing conflict handling has been demonstrated on two synchronized devices.

---

## Phase 6 - Offline and performance hardening

### Objectives

Meet all NFR targets and prove the section 14 release acceptance criteria.

#### Features

- [ ] FR-50 through FR-53: Opening, editing, saving, search and graphs work without network access.
- [ ] NFR-01: Run on desktop and mobile.
- [ ] NFR-02: Vault opening normally completes below two seconds.
- [ ] NFR-03: Search remains interactive for several thousand notes.
- [ ] NFR-04: Initial indexing reports progress and remains cancellable.
- [ ] NFR-05: UI stays responsive during reindex.
- [ ] NFR-06: Markdown remains valid plain text after every operation.
- [ ] NFR-07: A copied vault folder supports manual recovery.
- [ ] NFR-10: SQLite and cache locations are documented.
- [ ] NFR-11: App updates do not require vault reformatting.
- [ ] NFR-12: Personal data stays on the device.
- [ ] NFR-13: MVP interface is Spanish.
- [ ] NFR-14: Dark/light theme behavior is not an acceptance dependency.

#### Code verification

- [ ] Run an offline test suite with network disabled.
- [ ] Benchmark vault opening with a representative vault and record results.
- [ ] Benchmark title/body search with several thousand notes and record latency.
- [ ] Run initial indexing and cancellation tests with several thousand notes.
- [ ] Record UI responsiveness during reindex, graph creation and search.
- [ ] Test app update with the same plain-Markdown vault and rebuilt index.
- [ ] Verify no AI provider, account or remote endpoint is needed for startup or MVP use.
- [ ] Verify cache/index deletion does not remove or modify Markdown.
- [ ] Run packaged Windows and mobile builds from the release pipeline.

#### Manual verification

- [ ] Disable Wi-Fi and mobile data, then create, open, edit and search notes.
- [ ] Create, open and navigate folders offline.
- [ ] Open a local image/PDF link offline.
- [ ] Render the full graph and local graph offline.
- [ ] Copy the complete vault folder to a clean location and open it.
- [ ] Delete only the app index/cache and reindex to verify recovery.
- [ ] Test at normal, low-memory and low-storage conditions on mobile.
- [ ] Confirm all visible MVP labels and messages are Spanish.
- [ ] Verify no dark/light theme requirement is blocking release.

### Exit criteria

- [ ] Every item in section 14 is demonstrated.
- [ ] NFR-02 through NFR-05 results meet the measured limits.
- [ ] No MVP feature requires an internet connection.
- [ ] A clean vault copy can be opened after app reinstall or update.
- [ ] There are no unresolved crash, save-loss or silent-overwrite defects.

---

## Phase 7 - Packaging and release

### Objectives

Produce reproducible desktop/mobile releases and a final MVP verification record.

#### Features

- [ ] Package a Windows release.
- [ ] Package at least one mobile target selected during Phase 0.
- [ ] Include documented install, vault setup and recovery instructions in Spanish.
- [ ] Add a visible app version and no-account/no-AI-MVP state.
- [ ] Add a manual Reindex action.
- [ ] Add conflict and save-error UI for real users.

#### Code verification

- [ ] Release build is reproducible from documented commands.
- [ ] Automated test suite runs against the packaged desktop build.
- [ ] Automated or semi-automated smoke test runs against the packaged mobile build.
- [ ] Upgrade test starts from the previous MVP build when available.
- [ ] Release artifacts exclude development secrets and unnecessary network dependencies.

#### Manual verification

- [ ] Install, create a vault and add/delete a note on each target platform.
- [ ] Copy the release vault to an external backup and open it in a clean app install.
- [ ] Complete the full section 14 acceptance walkthrough once on PC and once on mobile.
- [ ] Record pass/fail evidence with date, build, device and vault size.
- [ ] Verify app crash/restart leaves no corrupt Markdown file.

### Exit criteria

- [ ] Release artifacts are available and installable.
- [ ] Windows and selected mobile target pass the MVP smoke test.
- [ ] A single reviewable verification report records every section 14 result.
- [ ] Later AI modules remain excluded and isolated.

---

## 4. Section 14 acceptance matrix

Mark each item only after a matching test and manual result exist.

| ID | Acceptance objective | Code evidence | Manual evidence |
|---|---|---|---|
| AC-01 | Select or create a vault on PC/mobile | Platform vault tests | PC/mobile vault walkthrough |
| AC-02 | Create, rename, open and delete Markdown notes | File-operation unit/UI tests | Confirm create/rename/open/delete recovery |
| AC-03 | Organize notes into folders | Folder/repository tests | Create, navigate and move folders |
| AC-04 | Markdown edits survive reopening | Save/reopen/round-trip tests | Edit/restart/reopen on PC/mobile |
| AC-05 | Editor supports Wikilinks/local attachments | Parser/editor/attachment tests | Insert and open Wikilink/file/image/PDF |
| AC-06 | Wikilinks resolve and show backlinks | Resolution/backlink tests | Resolve alias/path and inspect backlinks |
| AC-07 | Local/full graph show resolved connections | Graph edge/filter tests | Inspect local/full graphs and open nodes |
| AC-08 | Search and all filters work | FTS5/filter tests | Search, combine filters and verify result set |
| AC-09 | App works without internet | Offline suite/network audit | Airplane/disabled-network walkthrough |
| AC-10 | Syncthing conflicts detect and resolve | Conflict/retention tests | Concurrent-device conflict walkthrough |
| AC-11 | Reindex restores SQLite index | Delete-index/reindex tests | Delete state, reindex and verify search/graph |
| AC-12 | Markdown remains plain and portable | UTF-8/plain-text round-trip tests | Copy vault and open Markdown externally |
| AC-13 | Several-thousand-note vault stays responsive | Search/index/graph benchmarks | Timed PC/mobile navigation walkthrough |
| AC-14 | MVP does not require AI/account | Dependency/startup tests | Use every core feature with no account/provider |

## 5. Verification evidence template

Use this record for each phase or acceptance item:

```markdown
## Verification record

- Requirement:
- Phase:
- Build/device:
- Vault size:
- Date:
- Automated test command(s):
- Automated result:
- Manual steps:
- Manual result:
- Evidence: logs, screenshot or recording location
- Reviewer:
```

## 6. Work sequence rules

1. Finish Phase 0 before selecting final UI dependencies.
2. Do not add graph UI until the vault and index data model are stable.
3. Do not implement AI, RAG or module features in any MVP phase.
4. Treat Markdown as source truth in every phase.
5. Treat SQLite and caches as disposable derived state.
6. Keep platform APIs behind an adapter.
7. Reuse maintained components only if they preserve Markdown portability.
8. Add tests with the feature, not after the MVP is assembled.
9. Update this roadmap if a requirement or test changes, with the source specification section noted.
