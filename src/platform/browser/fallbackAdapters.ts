import type { AppStateAdapter, IndexAdapter, VaultFsAdapter } from '../types';

const NATIVE_REQUIRED_MSG =
  'Esta operación del sistema de archivos requiere ejecutar la aplicación nativa Tauri.';

export function createBrowserVaultFsAdapter(): VaultFsAdapter {
  const fail = async <T>(): Promise<T> => {
    throw new Error(NATIVE_REQUIRED_MSG);
  };

  return {
    pickVaultFolder: () => fail(),
    validateVaultPath: () => fail(),
    listEntries: () => fail(),
    readTextFile: () => fail(),
    writeTextFileAtomic: () => fail(),
    readFileMetadata: () => fail(),
    createFolder: () => fail(),
    renameEntry: () => fail(),
    moveEntry: () => fail(),
    trashEntry: () => fail(),
    exists: () => fail(),
  };
}

export function createBrowserAppStateAdapter(): AppStateAdapter {
  const fail = async <T>(): Promise<T> => {
    throw new Error(NATIVE_REQUIRED_MSG);
  };

  return {
    getAppStateDir: () => fail(),
    getVaultStateDir: () => fail(),
    readStateJson: () => fail(),
    writeStateJson: () => fail(),
    deleteVaultState: () => fail(),
    writeConflictBackup: () => fail(),
  };
}

export function createBrowserIndexAdapter(): IndexAdapter {
  const fail = async <T>(): Promise<T> => {
    throw new Error(NATIVE_REQUIRED_MSG);
  };

  return {
    checkHealth: () => fail(),
    rebuildFromVault: () => fail(),
    searchFts: () => fail(),
    deleteIndex: () => fail(),
  };
}
