import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { AppStateAdapter } from '../types';
import {
  atomicWriteBytesNode,
  resolveVaultRelativePath,
} from './nodeVaultFsAdapter';

export async function deriveNodeVaultId(vaultRoot: string): Promise<string> {
  const resolved = await fs.realpath(vaultRoot).catch(() => path.resolve(vaultRoot));
  let normalized = resolved.replace(/\\/g, '/');
  if (process.platform === 'win32') {
    normalized = normalized.toLowerCase();
  }
  return crypto.createHash('sha256').update(normalized, 'utf8').digest('hex').slice(0, 16);
}

export async function deriveNodeVaultStateDir(
  appStateRoot: string,
  vaultRoot: string,
): Promise<string> {
  const vaultId = await deriveNodeVaultId(vaultRoot);
  return path.join(path.resolve(appStateRoot), 'vaults', vaultId);
}

export function createNodeAppStateAdapter(appStateRoot: string): AppStateAdapter {
  const resolvedRoot = path.resolve(appStateRoot);

  async function resolveBase(vaultRoot: string | null): Promise<string> {
    return vaultRoot
      ? deriveNodeVaultStateDir(resolvedRoot, vaultRoot)
      : resolvedRoot;
  }

  return {
    async getAppStateDir(): Promise<string> {
      await fs.mkdir(resolvedRoot, { recursive: true });
      return resolvedRoot;
    },

    async getVaultStateDir(vaultRoot: string): Promise<string> {
      return deriveNodeVaultStateDir(resolvedRoot, vaultRoot);
    },

    async readStateJson<T>(
      vaultRoot: string | null,
      relativeStatePath: string,
    ): Promise<T | null> {
      const base = await resolveBase(vaultRoot);
      const target = resolveVaultRelativePath(base, relativeStatePath, false);
      const raw = await fs.readFile(target, 'utf8').catch(() => null);
      if (raw === null) {
        return null;
      }
      return JSON.parse(raw) as T;
    },

    async writeStateJson<T>(
      vaultRoot: string | null,
      relativeStatePath: string,
      data: T,
    ): Promise<void> {
      const base = await resolveBase(vaultRoot);
      const target = resolveVaultRelativePath(base, relativeStatePath, false);
      const serialized = JSON.stringify(data, null, 2);
      await atomicWriteBytesNode(target, Buffer.from(serialized, 'utf8'));
    },

    async deleteVaultState(vaultRoot: string): Promise<void> {
      const stateDir = await deriveNodeVaultStateDir(resolvedRoot, vaultRoot);
      await fs.rm(stateDir, { recursive: true, force: true });
    },

    async writeConflictBackup(
      vaultRoot: string,
      originalRelativePath: string,
      contentBytes: Uint8Array,
      timestampIso: string,
    ): Promise<string> {
      const stateDir = await deriveNodeVaultStateDir(resolvedRoot, vaultRoot);
      const stamp = timestampIso.replace(/[:\-.]/g, '');
      const sanitized = originalRelativePath
        .replace(/\\/g, '/')
        .replace(/^\/+|\/+$/g, '')
        .replace(/\//g, '__');
      const target = path.join(
        stateDir,
        'conflict-backups',
        `${stamp}_${sanitized}.conflict-backup.md`,
      );
      await atomicWriteBytesNode(target, contentBytes);
      return target;
    },
  };
}
