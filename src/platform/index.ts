import {
  createBrowserAppStateAdapter,
  createBrowserIndexAdapter,
  createBrowserVaultFsAdapter,
} from './browser/fallbackAdapters';
import { createBrowserShellAdapter } from './browser/shellAdapter';
import { createTauriAppStateAdapter } from './tauri/appStateAdapter';
import { createTauriIndexAdapter } from './tauri/indexAdapter';
import { createTauriShellAdapter } from './tauri/shellAdapter';
import { createTauriVaultFsAdapter } from './tauri/vaultFsAdapter';
import type { PlatformAdapters, ShellAdapter } from './types';

export type {
  AppRuntime,
  AppStateAdapter,
  FileMetadata,
  IndexAdapter,
  IndexHealth,
  MigrationResult,
  PlatformAdapters,
  RebuildSummary,
  SearchResult,
  ShellAdapter,
  ShellInfo,
  TextFileReadResult,
  TrashResult,
  VaultEntry,
  VaultFsAdapter,
  VaultValidationResult,
} from './types';

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function createShellAdapter(): ShellAdapter {
  return isTauriRuntime() ? createTauriShellAdapter() : createBrowserShellAdapter();
}

export function createPlatformAdapters(): PlatformAdapters {
  if (isTauriRuntime()) {
    return {
      shell: createTauriShellAdapter(),
      vaultFs: createTauriVaultFsAdapter(),
      appState: createTauriAppStateAdapter(),
      index: createTauriIndexAdapter(),
    };
  }

  return {
    shell: createBrowserShellAdapter(),
    vaultFs: createBrowserVaultFsAdapter(),
    appState: createBrowserAppStateAdapter(),
    index: createBrowserIndexAdapter(),
  };
}
