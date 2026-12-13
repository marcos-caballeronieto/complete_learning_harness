import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { EditorPocPanel } from './editor/EditorPocPanel';
import { GraphPocPanel } from './graph/GraphPocPanel';
import { ES_STRINGS } from './i18n/es';
import {
  createPlatformAdapters,
  type IndexHealth,
  type PlatformAdapters,
  type RebuildSummary,
  type SearchResult,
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

  const [indexHealth, setIndexHealth] = useState<IndexHealth | null>(null);
  const [rebuildSummary, setRebuildSummary] = useState<RebuildSummary | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<SearchResult[] | null>(null);
  const [indexBusy, setIndexBusy] = useState<boolean>(false);
  const [indexError, setIndexError] = useState<string | null>(null);
  const [indexNotice, setIndexNotice] = useState<string | null>(null);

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

  const resetIndexView = useCallback(() => {
    setIndexHealth(null);
    setRebuildSummary(null);
    setSearchQuery('');
    setSearchResults(null);
    setIndexError(null);
    setIndexNotice(null);
  }, []);

  const refreshIndexHealth = useCallback(
    async (vaultRoot: string) => {
      try {
        const health = await adapters.index.checkHealth(vaultRoot);
        setIndexHealth(health);
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        setIndexError(`${ES_STRINGS.index.errorPrefix} ${detail}`);
      }
    },
    [adapters],
  );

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
      resetIndexView();
      await refreshIndexHealth(session.vaultRoot);
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      setVaultError(`${ES_STRINGS.vault.errorPrefix} ${detail}`);
    } finally {
      setVaultBusy(false);
    }
  }, [adapters, refreshIndexHealth, resetIndexView, vaultSessionService]);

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
      resetIndexView();
      await refreshIndexHealth(session.vaultRoot);
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      setVaultError(`${ES_STRINGS.vault.errorPrefix} ${detail}`);
    } finally {
      setVaultBusy(false);
    }
  }, [refreshIndexHealth, resetIndexView, vaultSessionService]);

  const handleCloseVault = useCallback(() => {
    vaultSessionService.closeVault();
    setVaultSession(null);
    setVaultError(null);
    setVaultNotice(null);
    resetIndexView();
  }, [resetIndexView, vaultSessionService]);

  const handleRebuildIndex = useCallback(async () => {
    if (!vaultSession) return;
    setIndexBusy(true);
    setIndexError(null);
    setIndexNotice(null);
    try {
      const summary = await adapters.index.rebuildFromVault(vaultSession.vaultRoot);
      setRebuildSummary(summary);
      await refreshIndexHealth(vaultSession.vaultRoot);
      if (searchQuery.trim()) {
        const hits = await adapters.index.searchFts(vaultSession.vaultRoot, searchQuery);
        setSearchResults(hits);
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      setIndexError(`${ES_STRINGS.index.errorPrefix} ${detail}`);
    } finally {
      setIndexBusy(false);
    }
  }, [adapters, refreshIndexHealth, searchQuery, vaultSession]);

  const handleDeleteIndex = useCallback(async () => {
    if (!vaultSession) return;
    setIndexBusy(true);
    setIndexError(null);
    try {
      await adapters.index.deleteIndex(vaultSession.vaultRoot);
      setRebuildSummary(null);
      setSearchResults(null);
      setIndexHealth(null);
      setIndexNotice(ES_STRINGS.index.deletedNotice);
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      setIndexError(`${ES_STRINGS.index.errorPrefix} ${detail}`);
    } finally {
      setIndexBusy(false);
    }
  }, [adapters, vaultSession]);

  const handleSearch = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      if (!vaultSession) return;
      setIndexBusy(true);
      setIndexError(null);
      setIndexNotice(null);
      try {
        const hits = await adapters.index.searchFts(vaultSession.vaultRoot, searchQuery);
        setSearchResults(hits);
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        setIndexError(`${ES_STRINGS.index.errorPrefix} ${detail}`);
      } finally {
        setIndexBusy(false);
      }
    },
    [adapters, searchQuery, vaultSession],
  );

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

      {vaultSession ? (
        <section className="panel" aria-labelledby="index-heading">
          <div className="panel-header">
            <h2 id="index-heading">{ES_STRINGS.index.heading}</h2>
            <div className="action-row">
              <button
                type="button"
                className="btn-primary"
                onClick={() => void handleRebuildIndex()}
                disabled={indexBusy}
              >
                {indexBusy
                  ? ES_STRINGS.index.rebuildingButton
                  : ES_STRINGS.index.rebuildButton}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => void handleDeleteIndex()}
                disabled={indexBusy}
              >
                {ES_STRINGS.index.deleteButton}
              </button>
            </div>
          </div>

          <p className="panel-description">{ES_STRINGS.index.description}</p>

          {indexError ? (
            <div role="alert" className="alert-error">
              {indexError}
            </div>
          ) : null}

          {indexNotice ? <p className="panel-description">{indexNotice}</p> : null}

          {indexHealth || rebuildSummary ? (
            <dl className="diagnostics-grid">
              {indexHealth ? (
                <div className="diag-item">
                  <dt>{ES_STRINGS.index.fields.sqliteVersion}</dt>
                  <dd>
                    {indexHealth.sqliteVersion} ·{' '}
                    {indexHealth.fts5Enabled
                      ? ES_STRINGS.index.ftsReady
                      : ES_STRINGS.index.ftsMissing}
                  </dd>
                </div>
              ) : null}
              <div className="diag-item">
                <dt>{ES_STRINGS.index.fields.indexedNotes}</dt>
                <dd>
                  {rebuildSummary?.indexedNotes ?? indexHealth?.noteCount ?? 0}
                </dd>
              </div>
              {rebuildSummary ? (
                <>
                  <div className="diag-item">
                    <dt>{ES_STRINGS.index.fields.elapsedMs}</dt>
                    <dd>{rebuildSummary.elapsedMs} ms</dd>
                  </div>
                  <div className="diag-item">
                    <dt>{ES_STRINGS.index.fields.warnings}</dt>
                    <dd>{rebuildSummary.warnings.length}</dd>
                  </div>
                </>
              ) : null}
            </dl>
          ) : null}

          <form className="search-form" onSubmit={(e) => void handleSearch(e)}>
            <input
              type="search"
              className="search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={ES_STRINGS.index.searchPlaceholder}
              aria-label={ES_STRINGS.index.searchPlaceholder}
            />
            <button type="submit" className="btn-primary" disabled={indexBusy}>
              {indexBusy
                ? ES_STRINGS.index.searchingButton
                : ES_STRINGS.index.searchButton}
            </button>
          </form>

          {searchResults ? (
            searchResults.length > 0 ? (
              <ul className="search-results">
                {searchResults.map((hit) => (
                  <li key={hit.relativePath} className="search-result-item">
                    <strong>{hit.title}</strong>
                    <span className="search-result-path">{hit.relativePath}</span>
                    <p className="search-result-snippet">{hit.snippet}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="panel-description">{ES_STRINGS.index.noResults}</p>
            )
          ) : null}
        </section>
      ) : null}

      <EditorPocPanel
        vaultRoot={vaultSession?.vaultRoot ?? null}
        vaultFs={adapters.vaultFs}
      />

      <GraphPocPanel />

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
