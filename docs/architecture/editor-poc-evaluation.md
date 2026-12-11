# Markdown Editor POC Evaluation (Phase 0 — Step 0.5)

**Status:** Selected **Milkdown** (`@milkdown/kit` `7.25.0`, CommonMark + GFM) paired with **Unified/Remark** and a **Raw Markdown** toggle  
**Base specification:** [Complete Learning Harness - MVP Specification](../../specs/complete_learning_harness_spec.md) (§4.1, §5.2, §5.3, §7.2, §15 #2)  
**Test evidence:** [editorPoc.test.tsx](../../src/editor/editorPoc.test.tsx)

## 1. Requirements Checked

- **FR-10 / FR-11:** WYSIWYG editing on desktop and mobile while preserving plain UTF-8 Markdown as source of truth (`NFR-06`).
- **FR-12:** Headings, emphasis, lists (ordered/unordered), blockquotes, fenced code blocks, and GFM tables.
- **FR-13 / §5.3:** Wikilink support (`[[Note title]]`, `[[folder/Note title]]`, `[[Note title|Display text]]`) across edit and preview modes without corrupting syntax.
- **FR-14 / FR-15:** Direct Markdown links to local files and image/PDF embeds.
- **§5.2 YAML Frontmatter:** Optional frontmatter preserved verbatim (including unknown user keys); malformed frontmatter emits a non-fatal Spanish warning and never prevents editing or indexing.

## 2. Candidate Comparison

| Criterion | Milkdown (`@milkdown/kit` + ProseMirror + Remark) | BlockNote (`@blocknote/*`) |
|---|---|---|
| **Primary document model** | Markdown-native AST via Remark (`remark-parse` / `remark-stringify`) | Proprietary BlockNote JSON document (`PartialBlock[]`) |
| **Lossless Markdown round-trip** | Preserves CommonMark + GFM structures cleanly; frontmatter split/rejoined verbatim | Uses `blocksToMarkdownLossy`, which normalizes/drops unsupported Markdown constructs and nested attributes |
| **Wikilinks (`[[...]]`, `[[folder/Note]]`, `[[Note\|Alias]]`)** | Stored as plain inline text inside ProseMirror; `unescapeWikilinksOutsideCode` restores Remark's `\[` escaping outside code blocks/inline code | Requires custom inline content schemas and custom lossy serializer overrides |
| **YAML Frontmatter preservation** | Cleanly separated before Milkdown mount (`splitFrontmatter` / `joinFrontmatter`) so unknown keys remain untouched byte-for-byte | Not supported natively in block JSON; requires external wrapper and careful merge |
| **Mobile WebView / IME editing** | Mature ProseMirror editing surface + plain-text Wikilinks (no rigid atom-node cursor traps) + Raw Markdown fallback tab | Rich slash/drag block chrome adds heavier mobile touch & virtual-keyboard overhead |
| **Offline & bundle footprint** | 100% offline, MIT licensed, tree-shakeable kit | Larger UI-framework bundle with opinionated block toolbar chrome |

## 3. Selected Architecture

**Decision:** Select **Milkdown** (`@milkdown/kit` CommonMark + GFM + Listener) paired with **Unified/Remark** (`unified`, `remark-parse`, `remark-gfm`, `remark-stringify`, `unist-util-visit`), a React AST **Preview** (`MarkdownPreview`), and a **Raw Markdown** (`textarea`) fallback tab. **Reject BlockNote** due to its JSON-first authority and lossy Markdown serialization.

### Key Mitigations Verified in POC

1. **Remark square-bracket escaping:** `remark-stringify` (used internally by Milkdown) escapes `[` to `\[` in plain text. `unescapeWikilinksOutsideCode()` (`src/editor/wikilinks.ts`) deterministically restores valid Wikilinks (`[[Nota]]`, `[[carpeta/Nota]]`, `[[Nota|Alias]]`) while skipping fenced code blocks and inline code spans.
2. **Frontmatter safety:** `splitFrontmatter()` / `joinFrontmatter()` (`src/editor/frontmatter.ts`) keep valid YAML headers verbatim outside ProseMirror, and emit a non-fatal Spanish warning on malformed/unclosed headers while keeping all text editable.
3. **Mode parity:** Users can switch seamlessly between **WYSIWYG (Milkdown)**, **Markdown puro**, and **Vista previa** over the same in-memory Markdown string and save atomically via `VaultFsAdapter`.

## 4. Automated POC Evidence (`src/editor/editorPoc.test.tsx`)

1. **Real Milkdown round-trip:** Passed a representative note containing custom YAML frontmatter, headings, emphasis (`**negrita**`, `*cursiva*`, `~~tachado~~`), ordered/unordered lists, blockquote, fenced code with literal `[[no-enlace]]`, inline code `` `[[literal]]` ``, GFM table, local PDF link, local image, and all 3 Wikilink syntaxes through `roundTripThroughMilkdown()`. Verified all Wikilinks remained unescaped outside code and code spans remained untouched.
2. **Disk write & reopen round-trip:** Wrote the Milkdown-round-tripped note atomically to a temporary vault via `NodeFsPlatformAdapter`, reopened it, verified UTF-8 without BOM, and extracted exact Wikilink, Markdown link, and embed counts via `extractLinksFromMarkdown()`.
3. **Malformed frontmatter test:** Verified unclosed/invalid YAML emitted a Spanish warning without losing text or breaking Wikilink extraction.
4. **Edit <-> Preview mode switching:** Rendered `EditorPocPanel`, edited raw Markdown, verified interactive Wikilink chips in Preview, switched back to Raw Markdown and Milkdown WYSIWYG, and verified verbatim preservation.

*(Desktop verified; Android physical-device keyboard/IME check will be completed in Step 0.7.)*
