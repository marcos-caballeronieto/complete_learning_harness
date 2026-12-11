import { invoke } from '@tauri-apps/api/core';
import type {
  FileMetadata,
  TextFileReadResult,
  TrashResult,
  VaultEntry,
  VaultFsAdapter,
  VaultValidationResult,
} from '../types';

export function createTauriVaultFsAdapter(): VaultFsAdapter {
  return {
    pickVaultFolder(): Promise<string | null> {
      return invoke<string | null>('pick_vault_folder');
    },
    validateVaultPath(
      vaultRoot: string,
      options?: { createIfMissing?: boolean },
    ): Promise<VaultValidationResult> {
      return invoke<VaultValidationResult>('validate_vault_path', {
        vaultRoot,
        createIfMissing: options?.createIfMissing ?? false,
      });
    },
    listEntries(
      vaultRoot: string,
      options?: { relativeDir?: string; recursive?: boolean },
    ): Promise<VaultEntry[]> {
      return invoke<VaultEntry[]>('list_entries', {
        vaultRoot,
        relativeDir: options?.relativeDir ?? null,
        recursive: options?.recursive ?? true,
      });
    },
    readTextFile(vaultRoot: string, relativePath: string): Promise<TextFileReadResult> {
      return invoke<TextFileReadResult>('read_text_file', {
        vaultRoot,
        relativePath,
      });
    },
    writeTextFileAtomic(
      vaultRoot: string,
      relativePath: string,
      content: string,
      expectedSha256?: string,
    ): Promise<FileMetadata> {
      return invoke<FileMetadata>('write_text_file_atomic', {
        vaultRoot,
        relativePath,
        content,
        expectedSha256: expectedSha256 ?? null,
      });
    },
    readFileMetadata(vaultRoot: string, relativePath: string): Promise<FileMetadata> {
      return invoke<FileMetadata>('read_file_metadata', {
        vaultRoot,
        relativePath,
      });
    },
    createFolder(vaultRoot: string, relativePath: string): Promise<void> {
      return invoke<void>('create_folder', {
        vaultRoot,
        relativePath,
      });
    },
    renameEntry(
      vaultRoot: string,
      fromRelativePath: string,
      toRelativePath: string,
    ): Promise<void> {
      return invoke<void>('rename_entry', {
        vaultRoot,
        fromRelativePath,
        toRelativePath,
      });
    },
    moveEntry(
      vaultRoot: string,
      fromRelativePath: string,
      toRelativePath: string,
    ): Promise<void> {
      return invoke<void>('move_entry', {
        vaultRoot,
        fromRelativePath,
        toRelativePath,
      });
    },
    trashEntry(vaultRoot: string, relativePath: string): Promise<TrashResult> {
      return invoke<TrashResult>('trash_entry', {
        vaultRoot,
        relativePath,
      });
    },
    exists(vaultRoot: string, relativePath: string): Promise<boolean> {
      return invoke<boolean>('entry_exists', {
        vaultRoot,
        relativePath,
      });
    },
  };
}
