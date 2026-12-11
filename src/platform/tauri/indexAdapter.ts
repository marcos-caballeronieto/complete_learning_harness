import { invoke } from '@tauri-apps/api/core';
import type {
  IndexAdapter,
  IndexHealth,
  RebuildSummary,
  SearchResult,
} from '../types';

export function createTauriIndexAdapter(): IndexAdapter {
  return {
    checkHealth(vaultRoot: string): Promise<IndexHealth> {
      return invoke<IndexHealth>('index_check_health', { vaultRoot });
    },
    rebuildFromVault(vaultRoot: string): Promise<RebuildSummary> {
      return invoke<RebuildSummary>('index_rebuild_from_vault', { vaultRoot });
    },
    searchFts(
      vaultRoot: string,
      query: string,
      limit?: number,
    ): Promise<SearchResult[]> {
      return invoke<SearchResult[]>('index_search_fts', {
        vaultRoot,
        query,
        limit: limit ?? null,
      });
    },
    deleteIndex(vaultRoot: string): Promise<void> {
      return invoke<void>('index_delete', { vaultRoot });
    },
  };
}
