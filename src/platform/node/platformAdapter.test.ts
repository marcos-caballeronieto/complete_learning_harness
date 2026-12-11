import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createNodePlatformAdapters } from './index';

describe('Node platform adapter contracts (FR-01..FR-06, NFR-06, NFR-08, NFR-09, NFR-10)', () => {
  let tempRoot: string;
  let vaultDir: string;
  let appStateDir: string;

  beforeEach(async () => {
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'clh-adapter-test-'));
    vaultDir = path.join(tempRoot, 'boveda');
    appStateDir = path.join(tempRoot, 'app-state');
  });

  afterEach(async () => {
    await fs.rm(tempRoot, { recursive: true, force: true });
  });

  it('FR-01: validates existing and newly created vault folders', async () => {
    const { vaultFs } = createNodePlatformAdapters(appStateDir, {
      pickedFolder: vaultDir,
    });

    expect(await vaultFs.pickVaultFolder()).toBe(vaultDir);

    const missing = await vaultFs.validateVaultPath(vaultDir);
    expect(missing.valid).toBe(false);
    expect(missing.reason).toBeTruthy();

    const created = await vaultFs.validateVaultPath(vaultDir, {
      createIfMissing: true,
    });
    expect(created.valid).toBe(true);
    expect(created.reason).toBeNull();
  });

  it('FR-02, FR-03, NFR-06, NFR-08, NFR-09: writes UTF-8 atomically without BOM, creates Unicode folders, and enforces expectedSha256', async () => {
    const { vaultFs } = createNodePlatformAdapters(appStateDir);
    await vaultFs.validateVaultPath(vaultDir, { createIfMissing: true });

    await vaultFs.createFolder(vaultDir, 'Estudio/Gramática española');
    expect(await vaultFs.exists(vaultDir, 'Estudio/Gramática española')).toBe(true);

    const notePath = 'Estudio/Gramática española/Verbos regulares.md';
    const noteBody = '# Verbos regulares\n\nEjemplo con tilde y ñ: [[Conjugación]].\n';

    const meta = await vaultFs.writeTextFileAtomic(vaultDir, notePath, noteBody);
    expect(meta.sha256).toHaveLength(64);
    expect(meta.size).toBeGreaterThan(0);

    // Raw file bytes must be UTF-8 without BOM and leave no temp files behind
    const rawBytes = await fs.readFile(path.join(vaultDir, notePath));
    expect(Array.from(rawBytes.subarray(0, 3))).not.toEqual([0xef, 0xbb, 0xbf]);
    expect(rawBytes.toString('utf8')).toBe(noteBody);

    const dirItems = await fs.readdir(
      path.join(vaultDir, 'Estudio', 'Gramática española'),
    );
    expect(dirItems.some((name) => name.includes('.clh-tmp-'))).toBe(false);

    const readBack = await vaultFs.readTextFile(vaultDir, notePath);
    expect(readBack.content).toBe(noteBody);
    expect(readBack.metadata.sha256).toBe(meta.sha256);

    const statMeta = await vaultFs.readFileMetadata(vaultDir, notePath);
    expect(statMeta.sha256).toBe(meta.sha256);

    // Concurrent external modification guard
    await expect(
      vaultFs.writeTextFileAtomic(
        vaultDir,
        notePath,
        'Sobrescritura sin validar',
        'stale-hash',
      ),
    ).rejects.toThrow(/CONFLICT_EXTERNAL_MODIFICATION/);

    expect((await vaultFs.readTextFile(vaultDir, notePath)).content).toBe(noteBody);
  });

  it('FR-02, FR-04, FR-05, FR-06: renames, moves, trashes with recovery, and leaves unknown files untouched', async () => {
    const { vaultFs } = createNodePlatformAdapters(appStateDir);
    await vaultFs.validateVaultPath(vaultDir, { createIfMissing: true });

    const originalText = '# Nota portátil\n\nContenido original.\n';
    await vaultFs.writeTextFileAtomic(vaultDir, 'A/Nota.md', originalText);
    await vaultFs.writeTextFileAtomic(vaultDir, 'B/Ocupado.md', '# Existente\n');

    const binaryBytes = Buffer.from([0x00, 0x11, 0xfe, 0xff, 0x42]);
    await fs.writeFile(path.join(vaultDir, 'externo.txt'), 'texto externo', 'utf8');
    await fs.writeFile(path.join(vaultDir, 'adjunto.bin'), binaryBytes);
    await fs.writeFile(path.join(vaultDir, '.stfolder'), '', 'utf8');

    const entries = await vaultFs.listEntries(vaultDir, { recursive: true });
    expect(entries.map((e) => e.relativePath)).toEqual([
      '.stfolder',
      'A',
      'A/Nota.md',
      'B',
      'B/Ocupado.md',
      'adjunto.bin',
      'externo.txt',
    ]);

    // Rename and move preserve exact content and refuse overwriting existing target
    await expect(
      vaultFs.moveEntry(vaultDir, 'A/Nota.md', 'B/Ocupado.md'),
    ).rejects.toThrow();

    await vaultFs.renameEntry(vaultDir, 'A/Nota.md', 'A/Renombrada.md');
    await vaultFs.moveEntry(vaultDir, 'A/Renombrada.md', 'C/Movida.md');
    expect((await vaultFs.readTextFile(vaultDir, 'C/Movida.md')).content).toBe(
      originalText,
    );

    // Unknown external files remain untouched byte-for-byte
    expect(await fs.readFile(path.join(vaultDir, 'externo.txt'), 'utf8')).toBe(
      'texto externo',
    );
    expect(await fs.readFile(path.join(vaultDir, 'adjunto.bin'))).toEqual(binaryBytes);

    // Trash removes from vault and retains recovery copy in app state
    const trashResult = await vaultFs.trashEntry(vaultDir, 'C/Movida.md');
    expect(await vaultFs.exists(vaultDir, 'C/Movida.md')).toBe(false);
    expect(trashResult.backupPath).toBeTruthy();
    expect(await fs.readFile(trashResult.backupPath!, 'utf8')).toBe(originalText);
  });

  it('rejects path traversal and absolute paths outside vault boundaries', async () => {
    const { vaultFs } = createNodePlatformAdapters(appStateDir);
    await vaultFs.validateVaultPath(vaultDir, { createIfMissing: true });

    await expect(vaultFs.readTextFile(vaultDir, '../fuera.md')).rejects.toThrow();
    await expect(vaultFs.writeTextFileAtomic(vaultDir, '/absoluta.md', 'x')).rejects.toThrow();
    await expect(vaultFs.createFolder(vaultDir, 'sub/../../fuera')).rejects.toThrow();
  });

  it('NFR-10: stores app state outside vault, retains conflict backups, and deletes state safely', async () => {
    const { vaultFs, appState } = createNodePlatformAdapters(appStateDir);
    await vaultFs.validateVaultPath(vaultDir, { createIfMissing: true });
    await vaultFs.writeTextFileAtomic(vaultDir, 'diario.md', '# Diario\n');

    const rootStateDir = await appState.getAppStateDir();
    const vaultStateDir = await appState.getVaultStateDir(vaultDir);
    expect(vaultStateDir.startsWith(rootStateDir)).toBe(true);
    expect(vaultStateDir.startsWith(vaultDir)).toBe(false);

    await appState.writeStateJson(vaultDir, 'state-meta.json', { schemaVersion: 1 });
    const loaded = await appState.readStateJson<{ schemaVersion: number }>(
      vaultDir,
      'state-meta.json',
    );
    expect(loaded).toEqual({ schemaVersion: 1 });

    const losingBytes = Buffer.from('# Diario\n\nVersión perdedora.\n', 'utf8');
    const backupPath = await appState.writeConflictBackup(
      vaultDir,
      'diario.md',
      losingBytes,
      '2026-12-10T18:00:00.000Z',
    );
    expect(backupPath.startsWith(vaultStateDir)).toBe(true);
    expect(await fs.readFile(backupPath)).toEqual(losingBytes);

    // Deleting disposable app state leaves all Markdown notes intact
    await appState.deleteVaultState(vaultDir);
    expect(
      await appState.readStateJson(vaultDir, 'state-meta.json'),
    ).toBeNull();
    expect((await vaultFs.readTextFile(vaultDir, 'diario.md')).content).toBe(
      '# Diario\n',
    );
  });
});
