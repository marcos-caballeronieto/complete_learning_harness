# Agent Rules — Complete Learning Harness

## Git Commit Rules

1. **When to commit:**
   - Commit automatically at the end of every verified step or milestone.
   - Only commit after all automated checks, tests, and builds relevant to that step pass (and after any required manual verification for that step is confirmed).
2. **Atomicity:**
   - Keep one logical milestone or step per commit.
   - Never mix unrelated steps, experiments, or unfinished work into the same commit.
3. **Commit message format (Conventional Commits in English):**
   - Header: `<type>(<scope>): <imperative lowercase summary>` (<= 72 characters, no trailing period).
   - Allowed types: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`, `build`, `ci`, `perf`.
   - Scopes: phase or module name, e.g. `phase0`, `phase1`, `vault`, `editor`, `index`, `graph`, `sync`, `mvp`, `agents`.
   - Optional body: explain non-obvious architectural decisions or reference `FR-xx` / `NFR-xx` / `AC-xx` IDs when applicable.
4. **Pre-commit verification:**
   - Inspect `git status` and `git diff --cached` before committing to ensure only intended files are staged.
   - Ensure tests, typechecks, and builds pass before creating the commit.
5. **Git safety:**
   - Never run `git push` unless explicitly requested by the user.
   - Never rewrite history (`--amend`, `reset --hard`, `--force`) or bypass hooks (`--no-verify`) without explicit user approval.
   - Never stage secrets, `.env*`, `node_modules/`, `dist/`, `src-tauri/target/`, or derived SQLite/cache files.

## Core Project Invariants

- **Markdown is the source of truth:** All user notes live as plain UTF-8 `.md` files in a user-owned vault folder (`specs/constitution.md`).
- **SQLite and caches are disposable derived state:** Store all app state outside the synced vault folder (`docs/architecture/phase0-decisions.md`).
- **Platform adapter boundary:** Never import `@tauri-apps/*` outside `src/platform/tauri/` (`docs/architecture/platform-adapter.md`).
- **Offline & Spanish MVP:** No required network access, no accounts/AI in MVP, and all user-facing UI strings in Spanish (`es`).
