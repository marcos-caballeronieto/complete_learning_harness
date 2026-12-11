import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { ES_STRINGS } from './i18n/es';
import type { PlatformAdapters, ShellAdapter, ShellInfo } from './platform';

function collectSourceFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }

  return files;
}

function createMockPlatformAdapters(): PlatformAdapters {
  const stateStore = new Map<string, unknown>();
  let indexedCount = 0;

  return {
    shell: {
      getShellInfo: async () => ({
        appName: 'Complete Learning Harness',
        appVersion: '0.1.0',
        platform: 'windows-x86_64',
        locale: 'es',
        offlineOnly: true,
        appLocalDataDir: 'C:\\AppState',
        runtime: 'tauri',
      }),
    },
    vaultFs: {
      pickVaultFolder: async () => 'C:\\BovedaPrueba',
      validateVaultPath: async (root) => ({
        valid: true,
        canonicalPath: root,
        reason: null,
      }),
      listEntries: async () => [
        {
          relativePath: 'Inicio.md',
          name: 'Inicio.md',
          kind: 'file',
          extension: 'md',
          isMarkdown: true,
          isHidden: false,
          size: 120,
          modifiedAt: null,
        },
        {
          relativePath: 'notas.txt',
          name: 'notas.txt',
          kind: 'file',
          extension: 'txt',
          isMarkdown: false,
          isHidden: false,
          size: 20,
          modifiedAt: null,
        },
      ],
      readTextFile: async () => {
        throw new Error('not needed');
      },
      writeTextFileAtomic: async () => {
        throw new Error('not needed');
      },
      readFileMetadata: async () => {
        throw new Error('not needed');
      },
      createFolder: async () => {},
      renameEntry: async () => {},
      moveEntry: async () => {},
      trashEntry: async () => ({
        recoveredByOs: true,
        mechanism: 'os-trash',
        backupPath: null,
      }),
      exists: async () => false,
    },
    appState: {
      getAppStateDir: async () => 'C:\\AppState',
      getVaultStateDir: async () => 'C:\\AppState\\vaults\\abc123',
      readStateJson: async <T,>(vaultRoot: string | null, rel: string) =>
        (stateStore.get(`${vaultRoot ?? 'root'}:${rel}`) as T | undefined) ?? null,
      writeStateJson: async (vaultRoot, rel, data) => {
        stateStore.set(`${vaultRoot ?? 'root'}:${rel}`, data);
      },
      deleteVaultState: async () => {},
      writeConflictBackup: async () => 'C:\\AppState\\backup.md',
    },
    index: {
      checkHealth: async () => ({
        sqliteVersion: '3.46.1',
        fts5Enabled: true,
        schemaVersion: 1,
        parserVersion: 1,
        noteCount: indexedCount,
        dbPath: 'C:\\AppState\\vaults\\abc123\\index.sqlite',
      }),
      rebuildFromVault: async () => {
        indexedCount = 1;
        return {
          indexedNotes: 1,
          skippedNonMarkdown: 1,
          warnings: [],
          elapsedMs: 4,
          dbPath: 'C:\\AppState\\vaults\\abc123\\index.sqlite',
        };
      },
      searchFts: async (_vaultRoot, query) =>
        indexedCount > 0 && query.toLowerCase().includes('inicio')
          ? [
              {
                relativePath: 'Inicio.md',
                title: 'Inicio',
                snippet: 'Nota de «Inicio» en español',
                rank: -1.5,
                category: null,
                confidentiality: 'public',
              },
            ]
          : [],
      deleteIndex: async () => {
        indexedCount = 0;
      },
    },
  };
}

describe('Phase 0 Spanish shell (NFR-13 & platform adapter boundary)', () => {
  it('renders Spanish labels, offline badges, and shell diagnostics', async () => {
    const mockInfo: ShellInfo = {
      appName: 'Complete Learning Harness',
      appVersion: '0.1.0',
      platform: 'windows-x86_64',
      locale: 'es',
      offlineOnly: true,
      appLocalDataDir: 'C:\\Users\\Test\\AppData\\Local\\com.completelearningharness.app',
      runtime: 'tauri',
    };

    const adapter: ShellAdapter = {
      getShellInfo: async () => mockInfo,
    };

    render(<App shellAdapter={adapter} />);

    expect(screen.getByRole('heading', { name: ES_STRINGS.appTitle })).toBeInTheDocument();
    expect(screen.getByText(ES_STRINGS.appSubtitle)).toBeInTheDocument();
    expect(screen.getByText(ES_STRINGS.statusBadges.offline)).toBeInTheDocument();
    expect(screen.getByText(ES_STRINGS.statusBadges.noAccountOrAi)).toBeInTheDocument();
    expect(screen.getByText(ES_STRINGS.statusBadges.language)).toBeInTheDocument();

    expect(await screen.findByText('windows-x86_64')).toBeInTheDocument();
    expect(screen.getByText('Tauri nativo')).toBeInTheDocument();
    expect(screen.getByText(mockInfo.appLocalDataDir)).toBeInTheDocument();
  });

  it('displays errors in Spanish when the shell adapter fails', async () => {
    const failingAdapter: ShellAdapter = {
      getShellInfo: async () => {
        throw new Error('fallo de prueba');
      },
    };

    render(<App shellAdapter={failingAdapter} />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(ES_STRINGS.diagnostics.errorPrefix);
    expect(alert).toHaveTextContent('fallo de prueba');
  });

  it('FR-01, FR-07, FR-20: opens vault, rebuilds FTS5 index, searches, deletes index, and closes vault', async () => {
    const adapters = createMockPlatformAdapters();

    render(<App platformAdapters={adapters} />);
    await screen.findByText('windows-x86_64');

    expect(screen.getByText(ES_STRINGS.vault.noVaultOpen)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: ES_STRINGS.vault.pickButton }));

    expect(await screen.findByText('C:\\BovedaPrueba')).toBeInTheDocument();
    expect(screen.getByText('C:\\AppState\\vaults\\abc123')).toBeInTheDocument();
    expect(await screen.findByText(/3\.46\.1 · FTS5 activo/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: ES_STRINGS.index.rebuildButton }));
    expect(await screen.findByText('4 ms')).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(
      ES_STRINGS.index.searchPlaceholder,
    );
    fireEvent.change(searchInput, { target: { value: 'inicio' } });
    fireEvent.click(screen.getByRole('button', { name: ES_STRINGS.index.searchButton }));

    expect(await screen.findByText('Inicio.md')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: ES_STRINGS.index.deleteButton }));
    expect(await screen.findByText(ES_STRINGS.index.deletedNotice)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: ES_STRINGS.vault.closeButton }));
    expect(screen.getByText(ES_STRINGS.vault.noVaultOpen)).toBeInTheDocument();
  });

  it('keeps @tauri-apps/* imports isolated inside src/platform/tauri/', () => {
    const srcDir = path.resolve(process.cwd(), 'src');
    const tauriAdapterDir = path.join(srcDir, 'platform', 'tauri') + path.sep;
    const files = collectSourceFiles(srcDir);

    const violations = files.filter((filePath) => {
      if (filePath.startsWith(tauriAdapterDir)) {
        return false;
      }
      const content = fs.readFileSync(filePath, 'utf8');
      return /from\s+['"]@tauri-apps\//.test(content);
    });

    expect(violations).toEqual([]);
  });
});
