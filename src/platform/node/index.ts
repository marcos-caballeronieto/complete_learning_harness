import os from 'node:os';
import type { PlatformAdapters, ShellAdapter, ShellInfo } from '../types';
import { createNodeAppStateAdapter } from './nodeAppStateAdapter';
import { createNodeVaultFsAdapter, type NodeVaultFsOptions } from './nodeVaultFsAdapter';

export function createNodeShellAdapter(appStateRoot: string): ShellAdapter {
  return {
    async getShellInfo(): Promise<ShellInfo> {
      return {
        appName: 'Complete Learning Harness',
        appVersion: '0.1.0',
        platform: `${os.platform()}-${os.arch()}`,
        locale: 'es',
        offlineOnly: true,
        appLocalDataDir: appStateRoot,
        runtime: 'browser',
      };
    },
  };
}

export function createNodePlatformAdapters(
  appStateRoot: string,
  options?: NodeVaultFsOptions,
): PlatformAdapters {
  return {
    shell: createNodeShellAdapter(appStateRoot),
    vaultFs: createNodeVaultFsAdapter(appStateRoot, options),
    appState: createNodeAppStateAdapter(appStateRoot),
  };
}
