# Graph Library POC Evaluation (Phase 0 — Step 0.6)

**Status:** Selected **Sigma.js** (`sigma` `4.1.0`, WebGL2) + **Graphology** (`graphology` `0.26.0`)  
**Base specification:** [Complete Learning Harness - MVP Specification](../../specs/complete_learning_harness_spec.md) (§4.1, FR-33..FR-37, §15 #4)  
**Test evidence:** [graphPoc.test.tsx](../../src/graph/graphPoc.test.tsx)

## 1. Requirements Checked

- **FR-33:** Render local 1-hop graph around the active note and its resolved relations.
- **FR-34:** Render the full vault note/link graph.
- **FR-35:** Selecting a graph node opens/focuses its corresponding note.
- **FR-36:** Filter graphs deterministically by folder, category, and tags.
- **FR-37:** Keep graphs responsive for several thousand notes (3,000–5,000 nodes) on desktop and mobile WebViews.

## 2. Candidate Comparison

| Criterion | Sigma.js (`4.1.0`) + Graphology (`0.26.0`) | Cytoscape.js |
|---|---|---|
| **Rendering pipeline** | GPU-accelerated **WebGL2** (`WebGL2RenderingContext`) | 2D HTML5 Canvas (CPU path drawing per frame) |
| **3k–5k node pan/zoom fluidity** | Renders thousands of nodes & ~15k edges in WebGL buffers; dynamic `nodeReducer`/`edgeReducer` + `refresh({ skipIndexation: true })` avoids buffer rebuilds | Frame rate degrades noticeably past ~1,500–2,500 nodes + 5k+ edges on mobile/mid-range GPUs during pan/zoom |
| **Data model separation** | Clean separation between pure `Graph` (`graphology`, runnable in tests/workers without DOM) and WebGL viewport (`Sigma`) | Tightly coupled to mounted DOM/style engine |
| **Layout strategy** | Deterministic clustered Fibonacci layout computes coordinates in ~13–20 ms; coordinates can be cached in `<vault_state_dir>/cache/` | Built-in COSE/force layouts block main thread unless offloaded or precomputed |
| **Bundle & offline support** | 100% offline, MIT licensed; dynamically imported when WebGL2 is present (`sigma.esm` ~102 kB gzipped) | Larger monolithic bundle; no WebGL acceleration out of the box |

## 3. Measured Benchmark Results (`vitest run`, `src/graph/graphPoc.test.tsx`)

Measured on Windows x86_64 using `performance.now()` inside [graphEngine.ts](../../src/graph/graphEngine.ts) (`runLargeGraphBenchmark`):

| Metric | 3,000 nodes / 9,000 edges | 5,000 nodes / 15,000 edges |
|---|---:|---:|
| **Graph construction (`buildMs`)** | `792.89 ms` | `1331.4 ms` |
| **Clustered layout (`layoutMs`)** | `12.82 ms` | `20.09 ms` |
| **Combined AND filter (`filterMs`: folder + category + tag)** | `3.67 ms` | `6.35 ms` |
| **1-hop local graph extraction (`localGraphMs`)** | `5.87 ms` | `7.26 ms` |
| **20 spatial hit-tests (`hitTestMs`)** | `37.53 ms` | `33.94 ms` |

## 4. Selected Architecture

**Decision:** Select **Sigma.js v4 + Graphology** with:
1. **Deterministic clustered layout** (instantaneous, non-blocking) with future layout coordinate caching in `<vault_state_dir>/cache/` (outside authored Markdown).
2. **Dynamic `nodeReducer` / `edgeReducer` + `skipIndexation: true`** for instant folder/category/tag filtering and active-node neighborhood highlighting.
3. **On-demand loading & dynamic `import('sigma')`** so vault startup (`NFR-02`) stays under 2 seconds and environments without WebGL2 (such as `jsdom` tests) degrade cleanly.

*(Desktop verified; Android touch pan/zoom verification will be completed in Step 0.7.)*
