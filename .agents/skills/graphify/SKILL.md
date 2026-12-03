---
name: graphify
description: >-
  Builds and queries a local TypeScript/React codebase knowledge graph for meyker
  (graphify-out/graph.json and graphify-out/GRAPH_REPORT.md). Use this skill when
  mapping architecture, tracing module dependencies, finding who imports a file,
  identifying central "god nodes", or orienting in the codebase before broad file reads.
---

# Graphify (Meyker Codebase Knowledge Graph)

Use this skill to understand module relationships, exported symbols, and central
architecture in `meyker` without scanning dozens of raw files sequentially.

## Workflow

1. **Check or refresh the graph**:
   If `graphify-out/graph.json` does not exist or feels stale after recent edits,
   regenerate it:
   ```bash
   npm run graph:update
   ```
   *(Equivalent to `node .agents/skills/graphify/scripts/build-graph.mjs`.)*

2. **Get the high-level architecture**:
   Read [GRAPH_REPORT.md](../../../graphify-out/GRAPH_REPORT.md) for:
   - File, edge, and domain counts
   - Top **god nodes** (most-imported modules)
   - Domain-to-domain dependency overview

3. **Query specific nodes or symbols**:
   Use [query-graph.mjs](./scripts/query-graph.mjs) instead of loading the entire
   `graph.json` into context:
   - List top god nodes:
     ```bash
     node .agents/skills/graphify/scripts/query-graph.mjs --god-nodes
     ```
   - Inspect incoming dependents & outgoing imports for a file:
     ```bash
     node .agents/skills/graphify/scripts/query-graph.mjs --node src/db/index.ts
     ```
   - Search files or exported symbols by keyword:
     ```bash
     node .agents/skills/graphify/scripts/query-graph.mjs --search finance
     ```

4. **Read only the relevant source files**:
   Once the query identifies the exact files and exports involved, read only those
   target files.
