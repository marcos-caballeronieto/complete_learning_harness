import fs from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { ES_STRINGS } from './i18n/es';
import type { ShellAdapter, ShellInfo } from './platform';

function collectSourceFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }

  return files;
}

describe('Phase 0 Spanish shell (NFR-13 & platform adapter boundary)', () => {
  it('renders Spanish labels, offline badges, and shell diagnostics', async () => {
    const mockInfo: ShellInfo = {
      appName: 'Complete Learning Harness',
      appVersion: '0.1.0',
      platform: 'windows-x86_64',
      locale: 'es',
      offlineOnly: true,
      appLocalDataDir: 'C:\\Users\\Test\\AppData\\Local\\com.completelearningharness.app',
      runtime: 'tauri',
    };

    const adapter: ShellAdapter = {
      getShellInfo: async () => mockInfo,
    };

    render(<App shellAdapter={adapter} />);

    expect(screen.getByRole('heading', { name: ES_STRINGS.appTitle })).toBeInTheDocument();
    expect(screen.getByText(ES_STRINGS.appSubtitle)).toBeInTheDocument();
    expect(screen.getByText(ES_STRINGS.statusBadges.offline)).toBeInTheDocument();
    expect(screen.getByText(ES_STRINGS.statusBadges.noAccountOrAi)).toBeInTheDocument();
    expect(screen.getByText(ES_STRINGS.statusBadges.language)).toBeInTheDocument();

    expect(await screen.findByText('windows-x86_64')).toBeInTheDocument();
    expect(screen.getByText('Tauri nativo')).toBeInTheDocument();
    expect(screen.getByText(mockInfo.appLocalDataDir)).toBeInTheDocument();
  });

  it('displays errors in Spanish when the shell adapter fails', async () => {
    const failingAdapter: ShellAdapter = {
      getShellInfo: async () => {
        throw new Error('fallo de prueba');
      },
    };

    render(<App shellAdapter={failingAdapter} />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(ES_STRINGS.diagnostics.errorPrefix);
    expect(alert).toHaveTextContent('fallo de prueba');
  });

  it('keeps @tauri-apps/* imports isolated inside src/platform/tauri/', () => {
    const srcDir = path.resolve(process.cwd(), 'src');
    const tauriAdapterDir = path.join(srcDir, 'platform', 'tauri') + path.sep;
    const files = collectSourceFiles(srcDir);

    const violations = files.filter((filePath) => {
      if (filePath.startsWith(tauriAdapterDir)) {
        return false;
      }
      const content = fs.readFileSync(filePath, 'utf8');
      return /from\s+['"]@tauri-apps\//.test(content);
    });

    expect(violations).toEqual([]);
  });
});
