import type { AppStateAdapter, VaultEntry, VaultFsAdapter } from '../platform';

export interface AppConfig {
  lastVaultPath: string | null;
  knownVaults: string[];
  locale: 'es';
}

export interface VaultStateMeta {
  vaultPath: string;
  schemaVersion: number;
  parserVersion: number;
  lastOpenedAt: string;
}

export interface VaultSession {
  vaultRoot: string;
  stateDir: string;
  entries: VaultEntry[];
  markdownCount: number;
  otherFilesCount: number;
}

export interface VaultSessionService {
  openVault(
    vaultRoot: string,
    options?: { createIfMissing?: boolean },
  ): Promise<VaultSession>;
  closeVault(): void;
  reopenLastVault(): Promise<VaultSession | null>;
  getActiveSession(): VaultSession | null;
}

const APP_CONFIG_FILE = 'config.json';
const VAULT_STATE_META_FILE = 'state-meta.json';
const CURRENT_SCHEMA_VERSION = 1;
const CURRENT_PARSER_VERSION = 1;

export function createVaultSessionService(
  vaultFs: VaultFsAdapter,
  appState: AppStateAdapter,
): VaultSessionService {
  let activeSession: VaultSession | null = null;

  async function openVault(
    vaultRoot: string,
    options?: { createIfMissing?: boolean },
  ): Promise<VaultSession> {
    const validation = await vaultFs.validateVaultPath(vaultRoot, {
      createIfMissing: options?.createIfMissing ?? false,
    });

    if (!validation.valid) {
      throw new Error(
        validation.reason ?? 'No se pudo abrir la carpeta de bóveda seleccionada.',
      );
    }

    const canonicalRoot = validation.canonicalPath;
    const entries = await vaultFs.listEntries(canonicalRoot, { recursive: true });
    const stateDir = await appState.getVaultStateDir(canonicalRoot);

    const existingConfig = await appState.readStateJson<AppConfig>(null, APP_CONFIG_FILE);
    const knownVaults = Array.from(
      new Set([canonicalRoot, ...(existingConfig?.knownVaults ?? [])]),
    );

    const nextConfig: AppConfig = {
      lastVaultPath: canonicalRoot,
      knownVaults,
      locale: 'es',
    };
    await appState.writeStateJson(null, APP_CONFIG_FILE, nextConfig);

    const nextMeta: VaultStateMeta = {
      vaultPath: canonicalRoot,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      parserVersion: CURRENT_PARSER_VERSION,
      lastOpenedAt: new Date().toISOString(),
    };
    await appState.writeStateJson(canonicalRoot, VAULT_STATE_META_FILE, nextMeta);

    const markdownCount = entries.filter(
      (entry) => entry.kind === 'file' && entry.isMarkdown,
    ).length;
    const otherFilesCount = entries.filter(
      (entry) => entry.kind === 'file' && !entry.isMarkdown,
    ).length;

    activeSession = {
      vaultRoot: canonicalRoot,
      stateDir,
      entries,
      markdownCount,
      otherFilesCount,
    };

    return activeSession;
  }

  function closeVault(): void {
    activeSession = null;
  }

  async function reopenLastVault(): Promise<VaultSession | null> {
    const config = await appState.readStateJson<AppConfig>(null, APP_CONFIG_FILE);
    if (!config?.lastVaultPath) {
      return null;
    }
    return openVault(config.lastVaultPath);
  }

  function getActiveSession(): VaultSession | null {
    return activeSession;
  }

  return {
    openVault,
    closeVault,
    reopenLastVault,
    getActiveSession,
  };
}
