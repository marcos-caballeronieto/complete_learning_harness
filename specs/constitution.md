# Complete Learning Harness Constitution

## Purpose

Complete Learning Harness is a modular, local-first Personal Knowledge Manager for learning and organizing information.

## Core rules

1. Markdown in a user-owned vault is the source of truth.
2. SQL is a derived index and cache that can be rebuilt from Markdown.
3. The application works offline and does not require remote accounts.
4. The vault can be synchronized by the user through tools such as Syncthing and Tailscale.
5. The MVP contains only the Markdown vault, navigation, search, backlinks and graphs.
6. AI is optional and must use only context explicitly selected by the user.
7. Simple deterministic behavior is preferred over AI.
8. Later modules must be isolated behind stable interfaces.
9. User data must remain portable and recoverable as plain Markdown.
10. Existing maintained open-source software should be reused when it reduces effort without compromising portability.

## MVP

The MVP is defined by [Complete Learning Harness - MVP Specification](./complete_learning_harness_spec.md). It targets desktop and mobile and uses native/local-first architecture.

## Module sequence

Modules will be implemented after the MVP is stable. The tentative sequence is:

1. Chat and tutor AI
2. Language harness
3. General AI learning harness
4. RAG knowledge graph
5. Project management
6. Habits and objectives
7. Calendar
8. Active recall