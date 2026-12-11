import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createNodePlatformAdapters } from '../platform/node';

describe('Index delete and rebuild from Markdown (FR-07, FR-20, FR-26, NFR-10)', () => {
  let tempRoot: string;
  let vaultDir: string;
  let appStateDir: string;

  beforeEach(async () => {
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'clh-index-rebuild-'));
    vaultDir = path.join(tempRoot, 'vault');
    appStateDir = path.join(tempRoot, 'app-state');
    await fs.mkdir(path.join(vaultDir, 'Lengua'), { recursive: true });

    await fs.writeFile(
      path.join(vaultDir, 'Lengua', 'Gramática.md'),
      '---\ncategory: estudio\ntags: [español, verbos]\n---\n\n# Gramática española\n\nConjugación de verbos regulares.\n',
      'utf8',
    );
    await fs.writeFile(
      path.join(vaultDir, 'Física.md'),
      '# Mecánica clásica\n\nLeyes de movimiento y energía.\n',
      'utf8',
    );
    await fs.writeFile(
      path.join(vaultDir, 'externo.txt'),
      'documento externo sin modificar',
      'utf8',
    );
  });

  afterEach(async () => {
    await fs.rm(tempRoot, { recursive: true, force: true });
  });

  it('indexes Markdown, searches title and body, deletes local state, and rebuilds identically', async () => {
    const { index, appState } = createNodePlatformAdapters(appStateDir);

    const summary1 = await index.rebuildFromVault(vaultDir);
    expect(summary1.indexedNotes).toBe(2);
    expect(summary1.skippedNonMarkdown).toBe(1);
    expect(summary1.dbPath.startsWith(appStateDir)).toBe(true);
    expect(summary1.dbPath.startsWith(vaultDir)).toBe(false);

    const titleHits1 = await index.searchFts(vaultDir, 'gramatica');
    expect(titleHits1).toHaveLength(1);
    expect(titleHits1[0].relativePath).toBe('Lengua/Gramática.md');

    const bodyHits1 = await index.searchFts(vaultDir, 'energia');
    expect(bodyHits1).toHaveLength(1);
    expect(bodyHits1[0].relativePath).toBe('Física.md');

    // Delete entire derived app state for this vault
    await appState.deleteVaultState(vaultDir);

    // Search after deletion yields empty without touching Markdown
    expect(await index.searchFts(vaultDir, 'gramatica')).toEqual([]);
    expect(await fs.readFile(path.join(vaultDir, 'externo.txt'), 'utf8')).toBe(
      'documento externo sin modificar',
    );
    expect(
      await fs.readFile(path.join(vaultDir, 'Lengua', 'Gramática.md'), 'utf8'),
    ).toContain('Conjugación de verbos regulares.');

    // Rebuild solely from Markdown and confirm identical results
    const summary2 = await index.rebuildFromVault(vaultDir);
    expect(summary2.indexedNotes).toBe(2);

    const titleHits2 = await index.searchFts(vaultDir, 'gramatica');
    const bodyHits2 = await index.searchFts(vaultDir, 'energia');
    expect(titleHits2.map((h) => h.relativePath)).toEqual(
      titleHits1.map((h) => h.relativePath),
    );
    expect(bodyHits2.map((h) => h.relativePath)).toEqual(
      bodyHits1.map((h) => h.relativePath),
    );
  });
});
