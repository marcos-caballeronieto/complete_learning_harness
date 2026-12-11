import { invoke } from '@tauri-apps/api/core';
import type { AppStateAdapter } from '../types';

export function createTauriAppStateAdapter(): AppStateAdapter {
  return {
    getAppStateDir(): Promise<string> {
      return invoke<string>('get_app_state_dir');
    },
    getVaultStateDir(vaultRoot: string): Promise<string> {
      return invoke<string>('get_vault_state_dir', { vaultRoot });
    },
    readStateJson<T>(
      vaultRoot: string | null,
      relativeStatePath: string,
    ): Promise<T | null> {
      return invoke<T | null>('read_state_json', {
        vaultRoot,
        relativeStatePath,
      });
    },
    writeStateJson<T>(
      vaultRoot: string | null,
      relativeStatePath: string,
      data: T,
    ): Promise<void> {
      return invoke<void>('write_state_json', {
        vaultRoot,
        relativeStatePath,
        data,
      });
    },
    deleteVaultState(vaultRoot: string): Promise<void> {
      return invoke<void>('delete_vault_state', { vaultRoot });
    },
    writeConflictBackup(
      vaultRoot: string,
      originalRelativePath: string,
      contentBytes: Uint8Array,
      timestampIso: string,
    ): Promise<string> {
      return invoke<string>('write_conflict_backup', {
        vaultRoot,
        originalRelativePath,
        contentBytes: Array.from(contentBytes),
        timestampIso,
      });
    },
  };
}
