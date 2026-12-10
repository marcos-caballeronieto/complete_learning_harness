import { createBrowserShellAdapter } from './browser/shellAdapter';
import { createTauriShellAdapter } from './tauri/shellAdapter';
import type { ShellAdapter } from './types';

export type { AppRuntime, ShellAdapter, ShellInfo } from './types';

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function createShellAdapter(): ShellAdapter {
  return isTauriRuntime() ? createTauriShellAdapter() : createBrowserShellAdapter();
}
