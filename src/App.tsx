import { useCallback, useEffect, useMemo, useState } from 'react';
import { ES_STRINGS } from './i18n/es';
import {
  createPlatformAdapters,
  type PlatformAdapters,
  type ShellAdapter,
  type ShellInfo,
} from './platform';
import {
  createVaultSessionService,
  type VaultSession,
} from './services/vaultSession';

export interface AppProps {
  shellAdapter?: ShellAdapter;
  platformAdapters?: PlatformAdapters;
}

export function App({ shellAdapter, platformAdapters }: AppProps) {
  const adapters = useMemo(() => {
    const base = platformAdapters ?? createPlatformAdapters();
    if (shellAdapter && !platformAdapters) {
      return { ...base, shell: shellAdapter };
    }
    return base;
  }, [platformAdapters, shellAdapter]);

  const vaultSessionService = useMemo(
    () => createVaultSessionService(adapters.vaultFs, adapters.appState),
    [adapters],
  );

  const [info, setInfo] = useState<ShellInfo | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [vaultSession, setVaultSession] = useState<VaultSession | null>(null);
  const [vaultBusy, setVaultBusy] = useState<boolean>(false);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [vaultNotice, setVaultNotice] = useState<string | null>(null);

  const loadInfo = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const next = await adapters.shell.getShellInfo();
      setInfo(next);
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      setError(`${ES_STRINGS.diagnostics.errorPrefix} ${detail}`);
    } finally {
      setLoading(false);
    }
  }, [adapters]);

  useEffect(() => {
    void loadInfo();
  }, [loadInfo]);

  const handlePickVault = useCallback(async () => {
    setVaultBusy(true);
    setVaultError(null);
    setVaultNotice(null);
    try {
      const picked = await adapters.vaultFs.pickVaultFolder();
      if (!picked) {
        return;
      }
      const session = await vaultSessionService.openVault(picked);
      setVaultSession(session);
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      setVaultError(`${ES_STRINGS.vault.errorPrefix} ${detail}`);
    } finally {
      setVaultBusy(false);
    }
  }, [adapters, vaultSessionService]);

  const handleReopenLastVault = useCallback(async () => {
    setVaultBusy(true);
    setVaultError(null);
    setVaultNotice(null);
    try {
      const session = await vaultSessionService.reopenLastVault();
      if (!session) {
        setVaultNotice(ES_STRINGS.vault.noLastVaultFound);
        return;
      }
      setVaultSession(session);
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      setVaultError(`${ES_STRINGS.vault.errorPrefix} ${detail}`);
    } finally {
      setVaultBusy(false);
    }
  }, [vaultSessionService]);

  const handleCloseVault = useCallback(() => {
    vaultSessionService.closeVault();
    setVaultSession(null);
    setVaultError(null);
    setVaultNotice(null);
  }, [vaultSessionService]);

  return (
    <main className="app-shell">
      <header className="app-header">
        <div className="header-top">
          <div>
            <h1 className="app-title">{ES_STRINGS.appTitle}</h1>
            <p className="app-subtitle">{ES_STRINGS.appSubtitle}</p>
          </div>
          <span className="phase-pill">{ES_STRINGS.phaseBadge}</span>
        </div>

        <div className="badge-row" aria-label="Estado de privacidad y sin conexión">
          <span className="status-badge">{ES_STRINGS.statusBadges.offline}</span>
          <span className="status-badge">{ES_STRINGS.statusBadges.noAccountOrAi}</span>
          <span className="status-badge">{ES_STRINGS.statusBadges.language}</span>
        </div>
      </header>

      <section className="panel" aria-labelledby="vault-heading">
        <div className="panel-header">
          <h2 id="vault-heading">{ES_STRINGS.vault.heading}</h2>
          <div className="action-row">
            <button
              type="button"
              className="btn-primary"
              onClick={() => void handlePickVault()}
              disabled={vaultBusy}
            >
              {ES_STRINGS.vault.pickButton}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => void handleReopenLastVault()}
              disabled={vaultBusy}
            >
              {ES_STRINGS.vault.reopenButton}
            </button>
            {vaultSession ? (
              <button
                type="button"
                className="btn-secondary"
                onClick={handleCloseVault}
                disabled={vaultBusy}
              >
                {ES_STRINGS.vault.closeButton}
              </button>
            ) : null}
          </div>
        </div>

        <p className="panel-description">{ES_STRINGS.vault.description}</p>

        {vaultBusy ? (
          <p className="panel-description">{ES_STRINGS.vault.openingStatus}</p>
        ) : null}

        {vaultError ? (
          <div role="alert" className="alert-error">
            {vaultError}
          </div>
        ) : null}

        {vaultNotice ? <p className="panel-description">{vaultNotice}</p> : null}

        {vaultSession ? (
          <dl className="diagnostics-grid">
            <div className="diag-item full-width">
              <dt>{ES_STRINGS.vault.fields.vaultRoot}</dt>
              <dd className="mono">{vaultSession.vaultRoot}</dd>
            </div>
            <div className="diag-item">
              <dt>{ES_STRINGS.vault.fields.markdownCount}</dt>
              <dd>{vaultSession.markdownCount}</dd>
            </div>
            <div className="diag-item">
              <dt>{ES_STRINGS.vault.fields.otherFilesCount}</dt>
              <dd>{vaultSession.otherFilesCount}</dd>
            </div>
            <div className="diag-item full-width">
              <dt>{ES_STRINGS.vault.fields.stateDir}</dt>
              <dd className="mono">{vaultSession.stateDir}</dd>
            </div>
          </dl>
        ) : (
          <p className="panel-description">{ES_STRINGS.vault.noVaultOpen}</p>
        )}
      </section>

      <section className="panel" aria-labelledby="diag-heading">
        <div className="panel-header">
          <h2 id="diag-heading">{ES_STRINGS.diagnostics.heading}</h2>
          <button
            type="button"
            className="btn-primary"
            onClick={() => void loadInfo()}
            disabled={loading}
          >
            {loading
              ? ES_STRINGS.diagnostics.refreshingButton
              : ES_STRINGS.diagnostics.refreshButton}
          </button>
        </div>

        <p className="panel-description">{ES_STRINGS.diagnostics.description}</p>

        {error ? (
          <div role="alert" className="alert-error">
            {error}
          </div>
        ) : null}

        {loading && !info ? (
          <p className="panel-description">{ES_STRINGS.diagnostics.loading}</p>
        ) : null}

        {info ? (
          <>
            <dl className="diagnostics-grid">
              <div className="diag-item">
                <dt>{ES_STRINGS.diagnostics.fields.platform}</dt>
                <dd>{info.platform}</dd>
              </div>
              <div className="diag-item">
                <dt>{ES_STRINGS.diagnostics.fields.version}</dt>
                <dd>{info.appVersion}</dd>
              </div>
              <div className="diag-item">
                <dt>{ES_STRINGS.diagnostics.fields.runtime}</dt>
                <dd>{ES_STRINGS.diagnostics.runtimeLabels[info.runtime]}</dd>
              </div>
              <div className="diag-item full-width">
                <dt>{ES_STRINGS.diagnostics.fields.appLocalDataDir}</dt>
                <dd className="mono">{info.appLocalDataDir}</dd>
              </div>
            </dl>
            <p className="state-note">{ES_STRINGS.diagnostics.stateNote}</p>
          </>
        ) : null}
      </section>

      <section className="panel" aria-labelledby="roadmap-heading">
        <h2 id="roadmap-heading">{ES_STRINGS.roadmap.heading}</h2>
        <div className="cards-grid">
          {ES_STRINGS.roadmap.cards.map((card) => (
            <article key={card.title} className="roadmap-card">
              <h3>{card.title}</h3>
              <span className="roadmap-status">{card.status}</span>
              <p>{card.detail}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}

export default App;
