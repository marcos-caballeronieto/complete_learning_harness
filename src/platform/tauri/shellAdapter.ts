import { invoke } from '@tauri-apps/api/core';
import type { ShellAdapter, ShellInfo } from '../types';

interface TauriShellInfoPayload {
  appName: string;
  appVersion: string;
  platform: string;
  locale: string;
  offlineOnly: boolean;
  appLocalDataDir: string;
}

/**
 * Tauri implementation of ShellAdapter.
 * This module is the sole boundary permitted to import @tauri-apps/* for shell diagnostics.
 */
export function createTauriShellAdapter(): ShellAdapter {
  return {
    async getShellInfo(): Promise<ShellInfo> {
      const payload = await invoke<TauriShellInfoPayload>('get_shell_info');
      return {
        ...payload,
        runtime: 'tauri',
      };
    },
  };
}
