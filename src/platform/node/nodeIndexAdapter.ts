import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  IndexAdapter,
  IndexHealth,
  RebuildSummary,
  SearchResult,
  VaultFsAdapter,
} from '../types';
import { deriveNodeVaultStateDir } from './nodeAppStateAdapter';
import { atomicWriteBytesNode } from './nodeVaultFsAdapter';

interface StoredPocNote {
  relativePath: string;
  title: string;
  body: string;
  category: string | null;
  confidentiality: string;
}

interface StoredPocIndex {
  schemaVersion: number;
  parserVersion: number;
  notes: StoredPocNote[];
}

const INDEX_POC_FILENAME = 'index-poc.json';

function foldDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function parseMarkdownLightweight(
  relativePath: string,
  content: string,
): {
  title: string;
  body: string;
  category: string | null;
  confidentiality: string;
  warning?: string;
} {
  const normalized = content.replace(/\r\n/g, '\n');
  let titleOverride: string | null = null;
  let category: string | null = null;
  let confidentiality = 'public';
  let warning: string | undefined;
  let body = normalized;

  if (normalized.startsWith('---\n')) {
    const afterOpen = normalized.slice(4);
    const endIdx = afterOpen.indexOf('\n---');
    if (endIdx === -1) {
      warning = `El encabezado YAML de '${relativePath}' no está cerrado; se indexará solo el contenido.`;
    } else {
      const fmBlock = afterOpen.slice(0, endIdx);
      const remainder = afterOpen.slice(endIdx + 4);
      if (remainder.length > 0 && !remainder.startsWith('\n')) {
        warning = `El encabezado YAML de '${relativePath}' no está delimitado correctamente; se indexará solo el contenido.`;
      } else {
        body = remainder.startsWith('\n') ? remainder.slice(1) : remainder;
        for (const rawLine of fmBlock.split('\n')) {
          const trimmed = rawLine.trim();
          if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('- ')) {
            continue;
          }
          const colonIdx = trimmed.indexOf(':');
          if (colonIdx <= 0) {
            warning = `El encabezado YAML de '${relativePath}' tiene un formato inválido; se indexará solo el contenido.`;
            titleOverride = null;
            category = null;
            confidentiality = 'public';
            body = normalized;
            break;
          }
          const key = trimmed.slice(0, colonIdx).trim();
          const val = trimmed
            .slice(colonIdx + 1)
            .trim()
            .replace(/^["']|["']$/g, '');
          if (key === 'title' && val) titleOverride = val;
          if (key === 'category' && val) category = val;
          if (key === 'confidentiality' && (val === 'private' || val === 'public')) {
            confidentiality = val;
          }
        }
      }
    }
  }

  let h1: string | null = null;
  for (const line of body.split('\n')) {
    const t = line.trim();
    if (t.startsWith('# ')) {
      h1 = t.slice(2).trim() || null;
      break;
    }
  }

  const stem = path.posix.basename(relativePath, '.md');
  return {
    title: titleOverride ?? h1 ?? stem,
    body,
    category,
    confidentiality,
    warning,
  };
}

export function createNodeIndexAdapter(
  appStateRoot: string,
  vaultFs: VaultFsAdapter,
): IndexAdapter {
  async function getIndexPath(vaultRoot: string): Promise<string> {
    const stateDir = await deriveNodeVaultStateDir(appStateRoot, vaultRoot);
    return path.join(stateDir, INDEX_POC_FILENAME);
  }

  async function readStoredIndex(vaultRoot: string): Promise<StoredPocIndex> {
    const indexPath = await getIndexPath(vaultRoot);
    const raw = await fs.readFile(indexPath, 'utf8').catch(() => null);
    if (!raw) {
      return { schemaVersion: 1, parserVersion: 1, notes: [] };
    }
    return JSON.parse(raw) as StoredPocIndex;
  }

  return {
    async checkHealth(vaultRoot: string): Promise<IndexHealth> {
      const indexPath = await getIndexPath(vaultRoot);
      const stored = await readStoredIndex(vaultRoot);
      return {
        sqliteVersion: 'node-test-poc',
        fts5Enabled: true,
        schemaVersion: stored.schemaVersion,
        parserVersion: stored.parserVersion,
        noteCount: stored.notes.length,
        dbPath: indexPath,
      };
    },

    async rebuildFromVault(vaultRoot: string): Promise<RebuildSummary> {
      const started = Date.now();
      const entries = await vaultFs.listEntries(vaultRoot, { recursive: true });
      const notes: StoredPocNote[] = [];
      const warnings: string[] = [];
      let skippedNonMarkdown = 0;

      for (const entry of entries) {
        if (entry.kind !== 'file') {
          continue;
        }
        if (!entry.isMarkdown) {
          skippedNonMarkdown += 1;
          continue;
        }
        const readRes = await vaultFs.readTextFile(vaultRoot, entry.relativePath);
        const parsed = parseMarkdownLightweight(entry.relativePath, readRes.content);
        if (parsed.warning) {
          warnings.push(parsed.warning);
        }
        notes.push({
          relativePath: entry.relativePath,
          title: parsed.title,
          body: parsed.body,
          category: parsed.category,
          confidentiality: parsed.confidentiality,
        });
      }

      const indexPath = await getIndexPath(vaultRoot);
      const payload: StoredPocIndex = {
        schemaVersion: 1,
        parserVersion: 1,
        notes,
      };
      await atomicWriteBytesNode(
        indexPath,
        Buffer.from(JSON.stringify(payload, null, 2), 'utf8'),
      );

      return {
        indexedNotes: notes.length,
        skippedNonMarkdown,
        warnings,
        elapsedMs: Date.now() - started,
        dbPath: indexPath,
      };
    },

    async searchFts(
      vaultRoot: string,
      query: string,
      limit = 50,
    ): Promise<SearchResult[]> {
      const terms = query
        .split(/\s+/)
        .map((t) => foldDiacritics(t.replace(/"/g, '').trim()))
        .filter((t) => t.length > 0);

      if (terms.length === 0) {
        return [];
      }

      const stored = await readStoredIndex(vaultRoot);
      const matches: SearchResult[] = [];

      for (const note of stored.notes) {
        const foldedTitle = foldDiacritics(note.title);
        const foldedBody = foldDiacritics(note.body);

        let titleHits = 0;
        let bodyHits = 0;
        let allMatched = true;

        for (const term of terms) {
          const inTitle = foldedTitle.includes(term);
          const inBody = foldedBody.includes(term);
          if (!inTitle && !inBody) {
            allMatched = false;
            break;
          }
          if (inTitle) titleHits += 1;
          if (inBody) bodyHits += 1;
        }

        if (allMatched) {
          const rank = -(titleHits * 10 + bodyHits);
          const snippet =
            note.body.replace(/\s+/g, ' ').trim().slice(0, 120) || note.title;
          matches.push({
            relativePath: note.relativePath,
            title: note.title,
            snippet,
            rank,
            category: note.category,
            confidentiality: note.confidentiality,
          });
        }
      }

      matches.sort((a, b) => {
        if (a.rank !== b.rank) return a.rank - b.rank;
        return a.relativePath < b.relativePath
          ? -1
          : a.relativePath > b.relativePath
            ? 1
            : 0;
      });

      return matches.slice(0, Math.max(1, limit));
    },

    async deleteIndex(vaultRoot: string): Promise<void> {
      const indexPath = await getIndexPath(vaultRoot);
      await fs.rm(indexPath, { force: true });
    },
  };
}
