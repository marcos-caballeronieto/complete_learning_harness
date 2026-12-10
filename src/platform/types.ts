export type AppRuntime = 'tauri' | 'browser';

export interface ShellInfo {
  appName: string;
  appVersion: string;
  platform: string;
  locale: string;
  offlineOnly: boolean;
  appLocalDataDir: string;
  runtime: AppRuntime;
}

export interface ShellAdapter {
  getShellInfo(): Promise<ShellInfo>;
}
