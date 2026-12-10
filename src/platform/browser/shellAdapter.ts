import type { ShellAdapter, ShellInfo } from '../types';

/**
 * Offline browser/test fallback when running outside the native Tauri shell.
 */
export function createBrowserShellAdapter(): ShellAdapter {
  return {
    async getShellInfo(): Promise<ShellInfo> {
      return {
        appName: 'Complete Learning Harness',
        appVersion: '0.1.0',
        platform: typeof navigator !== 'undefined' ? navigator.platform || 'web' : 'web',
        locale: 'es',
        offlineOnly: true,
        appLocalDataDir: '(modo navegador — sin almacenamiento nativo)',
        runtime: 'browser',
      };
    },
  };
}
