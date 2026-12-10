import { useCallback, useEffect, useMemo, useState } from 'react';
import { ES_STRINGS } from './i18n/es';
import { createShellAdapter, type ShellAdapter, type ShellInfo } from './platform';

export interface AppProps {
  shellAdapter?: ShellAdapter;
}

export function App({ shellAdapter }: AppProps) {
  const adapter = useMemo(() => shellAdapter ?? createShellAdapter(), [shellAdapter]);
  const [info, setInfo] = useState<ShellInfo | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadInfo = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const next = await adapter.getShellInfo();
      setInfo(next);
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      setError(`${ES_STRINGS.diagnostics.errorPrefix} ${detail}`);
    } finally {
      setLoading(false);
    }
  }, [adapter]);

  useEffect(() => {
    void loadInfo();
  }, [loadInfo]);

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
