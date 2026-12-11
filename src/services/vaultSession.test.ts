import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createNodePlatformAdapters } from '../platform/node';
import { createVaultSessionService } from './vaultSession';

describe('Vault startup lifecycle (FR-01, FR-06, NFR-10)', () => {
  let tempRoot: string;
  let vaultDir: string;
  let appStateDir: string;

  beforeEach(async () => {
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'clh-startup-test-'));
    vaultDir = path.join(tempRoot, 'vault-conocido');
    appStateDir = path.join(tempRoot, 'app-state');

    await fs.mkdir(path.join(vaultDir, 'Notas'), { recursive: true });
    await fs.writeFile(
      path.join(vaultDir, 'Inicio.md'),
      '# Inicio\n\nEnlace a [[Notas/Resumen]].\n',
      'utf8',
    );
    await fs.writeFile(
      path.join(vaultDir, 'Notas', 'Resumen.md'),
      '# Resumen\n\nContenido en español.\n',
      'utf8',
    );
    await fs.writeFile(path.join(vaultDir, 'leeme.txt'), 'archivo externo', 'utf8');
  });

  afterEach(async () => {
    await fs.rm(tempRoot, { recursive: true, force: true });
  });

  it('opens, closes, and reopens a known temporary vault without writing state inside the vault', async () => {
    const adapters1 = createNodePlatformAdapters(appStateDir);
    const service1 = createVaultSessionService(adapters1.vaultFs, adapters1.appState);

    // 1. Open vault
    const opened = await service1.openVault(vaultDir);
    expect(opened.markdownCount).toBe(2);
    expect(opened.otherFilesCount).toBe(1);
    expect(opened.stateDir.startsWith(appStateDir)).toBe(true);
    expect(opened.stateDir.startsWith(opened.vaultRoot)).toBe(false);

    // Vault folder itself must contain zero app-state files
    const vaultRootItems = await fs.readdir(vaultDir);
    expect(vaultRootItems.sort()).toEqual(['Inicio.md', 'Notas', 'leeme.txt']);

    // 2. Close vault
    service1.closeVault();
    expect(service1.getActiveSession()).toBeNull();

    // 3. Reopen from a fresh service instance (simulating app restart)
    const adapters2 = createNodePlatformAdapters(appStateDir);
    const service2 = createVaultSessionService(adapters2.vaultFs, adapters2.appState);

    const reopened = await service2.reopenLastVault();
    expect(reopened).not.toBeNull();
    expect(reopened!.vaultRoot).toBe(opened.vaultRoot);
    expect(reopened!.stateDir).toBe(opened.stateDir);
    expect(reopened!.markdownCount).toBe(2);
    expect(reopened!.otherFilesCount).toBe(1);

    // Markdown and external files remain untouched
    expect(await fs.readFile(path.join(vaultDir, 'Inicio.md'), 'utf8')).toBe(
      '# Inicio\n\nEnlace a [[Notas/Resumen]].\n',
    );
    expect(await fs.readFile(path.join(vaultDir, 'leeme.txt'), 'utf8')).toBe(
      'archivo externo',
    );
  });
});
