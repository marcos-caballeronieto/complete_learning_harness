import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  FileMetadata,
  TextFileReadResult,
  TrashResult,
  VaultEntry,
  VaultFsAdapter,
  VaultValidationResult,
} from '../types';
import { deriveNodeVaultStateDir } from './nodeAppStateAdapter';

export interface NodeVaultFsOptions {
  pickedFolder?: string | null;
}

export function sha256Hex(data: Uint8Array | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

export function normalizePosixPath(relPath: string): string {
  return relPath
    .replace(/\\/g, '/')
    .split('/')
    .filter((segment) => segment.length > 0 && segment !== '.')
    .join('/');
}

export function resolveVaultRelativePath(
  vaultRoot: string,
  relativePath: string,
  allowEmpty = false,
): string {
  if (relativePath.includes('\0')) {
    throw new Error('La ruta contiene caracteres nulos inválidos.');
  }

  const normalizedInput = relativePath.replace(/\\/g, '/');
  if (normalizedInput.startsWith('/') || /^[a-zA-Z]:/.test(normalizedInput)) {
    throw new Error('No se permiten rutas absolutas dentro de la bóveda.');
  }

  const trimmed = normalizedInput.replace(/^\/+|\/+$/g, '');
  if (!trimmed) {
    if (allowEmpty) {
      return path.resolve(vaultRoot);
    }
    throw new Error('La ruta relativa no puede estar vacía.');
  }

  const segments = trimmed.split('/').filter((s) => s.length > 0 && s !== '.');
  if (segments.some((s) => s === '..')) {
    throw new Error(`Ruta relativa fuera de los límites de la bóveda: ${relativePath}`);
  }

  const resolvedRoot = path.resolve(vaultRoot);
  const resolvedTarget = path.resolve(resolvedRoot, ...segments);
  const relativeCheck = path.relative(resolvedRoot, resolvedTarget);
  if (relativeCheck.startsWith('..') || path.isAbsolute(relativeCheck)) {
    throw new Error(`Ruta relativa fuera de los límites de la bóveda: ${relativePath}`);
  }

  return resolvedTarget;
}

export async function atomicWriteBytesNode(
  targetPath: string,
  bytes: Uint8Array,
): Promise<void> {
  const parent = path.dirname(targetPath);
  await fs.mkdir(parent, { recursive: true });

  const baseName = path.basename(targetPath);
  const tempPath = path.join(parent, `.${baseName}.clh-tmp-${crypto.randomUUID()}`);

  let handle: fs.FileHandle | null = null;
  try {
    handle = await fs.open(tempPath, 'wx');
    await handle.writeFile(bytes);
    await handle.sync();
    await handle.close();
    handle = null;
    await fs.rename(tempPath, targetPath);
  } catch (err) {
    if (handle) {
      await handle.close().catch(() => {});
    }
    await fs.rm(tempPath, { force: true }).catch(() => {});
    throw err;
  }
}

async function collectEntries(
  vaultRoot: string,
  currentDir: string,
  recursive: boolean,
  out: VaultEntry[],
): Promise<void> {
  const items = await fs.readdir(currentDir, { withFileTypes: true });
  for (const item of items) {
    const fullPath = path.join(currentDir, item.name);
    const stat = await fs.stat(fullPath);
    const rel = normalizePosixPath(path.relative(vaultRoot, fullPath));
    const isDir = stat.isDirectory();
    const extRaw = isDir ? '' : path.extname(item.name).slice(1).toLowerCase();
    const extension = extRaw.length > 0 ? extRaw : null;

    out.push({
      relativePath: rel,
      name: item.name,
      kind: isDir ? 'folder' : 'file',
      extension,
      isMarkdown: extension === 'md',
      isHidden: item.name.startsWith('.'),
      size: isDir ? 0 : stat.size,
      modifiedAt: stat.mtime ? stat.mtime.toISOString() : null,
    });

    if (isDir && recursive) {
      await collectEntries(vaultRoot, fullPath, true, out);
    }
  }
}

export function createNodeVaultFsAdapter(
  appStateRoot: string,
  options: NodeVaultFsOptions = {},
): VaultFsAdapter {
  return {
    async pickVaultFolder(): Promise<string | null> {
      return options.pickedFolder ?? null;
    },

    async validateVaultPath(
      vaultRoot: string,
      opts?: { createIfMissing?: boolean },
    ): Promise<VaultValidationResult> {
      const target = path.resolve(vaultRoot);
      let stat = await fs.stat(target).catch(() => null);

      if (!stat) {
        if (opts?.createIfMissing) {
          await fs.mkdir(target, { recursive: true });
          stat = await fs.stat(target);
        } else {
          return {
            valid: false,
            canonicalPath: target,
            reason: 'La carpeta seleccionada no existe.',
          };
        }
      }

      if (!stat.isDirectory()) {
        return {
          valid: false,
          canonicalPath: target,
          reason: 'La ruta seleccionada no es una carpeta.',
        };
      }

      const canonicalPath = await fs.realpath(target);
      await fs.readdir(canonicalPath);

      return {
        valid: true,
        canonicalPath,
        reason: null,
      };
    },

    async listEntries(
      vaultRoot: string,
      opts?: { relativeDir?: string; recursive?: boolean },
    ): Promise<VaultEntry[]> {
      const startDir = resolveVaultRelativePath(vaultRoot, opts?.relativeDir ?? '', true);
      const entries: VaultEntry[] = [];
      await collectEntries(vaultRoot, startDir, opts?.recursive ?? true, entries);
      entries.sort((a, b) =>
        a.relativePath < b.relativePath
          ? -1
          : a.relativePath > b.relativePath
            ? 1
            : 0,
      );
      return entries;
    },

    async readTextFile(
      vaultRoot: string,
      relativePath: string,
    ): Promise<TextFileReadResult> {
      const target = resolveVaultRelativePath(vaultRoot, relativePath, false);
      const bytes = await fs.readFile(target);
      const stat = await fs.stat(target);
      const content = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      return {
        relativePath: normalizePosixPath(relativePath),
        content,
        metadata: {
          size: stat.size,
          createdAt: stat.birthtime ? stat.birthtime.toISOString() : null,
          modifiedAt: stat.mtime ? stat.mtime.toISOString() : null,
          sha256: sha256Hex(bytes),
        },
      };
    },

    async writeTextFileAtomic(
      vaultRoot: string,
      relativePath: string,
      content: string,
      expectedSha256?: string,
    ): Promise<FileMetadata> {
      const target = resolveVaultRelativePath(vaultRoot, relativePath, false);

      if (expectedSha256 !== undefined) {
        const existingBytes = await fs.readFile(target).catch(() => null);
        if (!existingBytes) {
          throw new Error(
            `CONFLICT_EXTERNAL_MODIFICATION: El archivo '${relativePath}' ya no existe en disco.`,
          );
        }
        if (sha256Hex(existingBytes) !== expectedSha256) {
          throw new Error(
            `CONFLICT_EXTERNAL_MODIFICATION: El archivo '${relativePath}' cambió externamente antes de guardar.`,
          );
        }
      }

      const bytes = Buffer.from(content, 'utf8');
      await atomicWriteBytesNode(target, bytes);
      const stat = await fs.stat(target);
      return {
        size: stat.size,
        createdAt: stat.birthtime ? stat.birthtime.toISOString() : null,
        modifiedAt: stat.mtime ? stat.mtime.toISOString() : null,
        sha256: sha256Hex(bytes),
      };
    },

    async readFileMetadata(
      vaultRoot: string,
      relativePath: string,
    ): Promise<FileMetadata> {
      const target = resolveVaultRelativePath(vaultRoot, relativePath, false);
      const bytes = await fs.readFile(target);
      const stat = await fs.stat(target);
      return {
        size: stat.size,
        createdAt: stat.birthtime ? stat.birthtime.toISOString() : null,
        modifiedAt: stat.mtime ? stat.mtime.toISOString() : null,
        sha256: sha256Hex(bytes),
      };
    },

    async createFolder(vaultRoot: string, relativePath: string): Promise<void> {
      const target = resolveVaultRelativePath(vaultRoot, relativePath, false);
      await fs.mkdir(target, { recursive: true });
    },

    async renameEntry(
      vaultRoot: string,
      fromRelativePath: string,
      toRelativePath: string,
    ): Promise<void> {
      const from = resolveVaultRelativePath(vaultRoot, fromRelativePath, false);
      const to = resolveVaultRelativePath(vaultRoot, toRelativePath, false);

      await fs.stat(from).catch(() => {
        throw new Error(`El origen '${fromRelativePath}' no existe.`);
      });

      const destExists = await fs
        .stat(to)
        .then(() => true)
        .catch(() => false);
      if (destExists) {
        throw new Error(`Ya existe un elemento en el destino '${toRelativePath}'.`);
      }

      await fs.mkdir(path.dirname(to), { recursive: true });
      await fs.rename(from, to);
    },

    async moveEntry(
      vaultRoot: string,
      fromRelativePath: string,
      toRelativePath: string,
    ): Promise<void> {
      return this.renameEntry(vaultRoot, fromRelativePath, toRelativePath);
    },

    async trashEntry(
      vaultRoot: string,
      relativePath: string,
    ): Promise<TrashResult> {
      const target = resolveVaultRelativePath(vaultRoot, relativePath, false);
      await fs.stat(target).catch(() => {
        throw new Error(`No se encontró '${relativePath}' para eliminar.`);
      });

      const stateDir = await deriveNodeVaultStateDir(appStateRoot, vaultRoot);
      const trashDir = path.join(stateDir, 'trash');
      await fs.mkdir(trashDir, { recursive: true });

      const stamp = new Date().toISOString().replace(/[:\-.]/g, '');
      const sanitized = normalizePosixPath(relativePath).replace(/\//g, '__');
      const backupPath = path.join(trashDir, `${stamp}_${sanitized}`);

      try {
        await fs.rename(target, backupPath);
      } catch {
        await fs.cp(target, backupPath, { recursive: true });
        await fs.rm(target, { recursive: true, force: true });
      }

      return {
        recoveredByOs: false,
        mechanism: 'app-state-trash',
        backupPath,
      };
    },

    async exists(vaultRoot: string, relativePath: string): Promise<boolean> {
      const target = resolveVaultRelativePath(vaultRoot, relativePath, false);
      return fs
        .stat(target)
        .then(() => true)
        .catch(() => false);
    },
  };
}
