import { useCallback, useMemo, useState } from 'react';
import { ES_STRINGS } from '../i18n/es';
import type { VaultFsAdapter } from '../platform';
import { joinFrontmatter, splitFrontmatter } from './frontmatter';
import { extractLinksFromMarkdown } from './markdownPipeline';
import { MarkdownPreview } from './MarkdownPreview';
import { MilkdownEditor } from './MilkdownEditor';
import type { ParsedWikilink } from './wikilinks';

export type EditorMode = 'wysiwyg' | 'raw' | 'preview';

export const SAMPLE_POC_MARKDOWN = `---
category: estudio
tags:
  - español
  - gramática
confidentiality: public
custom_field: conservar-siempre
---

# Notas de gramática y enlaces

Texto con **negrita**, *cursiva* y ~~tachado~~.

> Las notas en Markdown siguen siendo la única fuente de verdad.

## Lista de temas

- Tiempos verbales: [[Verbos regulares]]
- Subcarpeta: [[Lengua/Subordinadas]]
- Alias legible: [[Verbos regulares|Conjugación básica]]

1. Primer paso de repaso
2. Segundo paso de repaso

\`\`\`ts
// Código literal: [[no-es-wikilink]]
const enlace = '[[literal]]';
\`\`\`

Ejemplo en línea: \`[[tampoco-es-wikilink]]\` y archivo [Manual PDF](./adjuntos/manual.pdf).

![Esquema de estudio](./adjuntos/esquema.png)

| Concepto | Ejemplo |
| --- | --- |
| Enlace | [[Verbos regulares]] |
| Estado | Activo |
`;

export interface EditorPocPanelProps {
  vaultRoot: string | null;
  vaultFs: VaultFsAdapter;
  initialMarkdown?: string;
}

export function EditorPocPanel({
  vaultRoot,
  vaultFs,
  initialMarkdown = SAMPLE_POC_MARKDOWN,
}: EditorPocPanelProps) {
  const [markdown, setMarkdown] = useState<string>(initialMarkdown);
  const [mode, setMode] = useState<EditorMode>('wysiwyg');
  const [noteRelPath, setNoteRelPath] = useState<string>('poc-editor.md');
  const [lastSha256, setLastSha256] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [clickedWikilink, setClickedWikilink] = useState<string | null>(null);

  const { frontmatterRaw, body, warning } = useMemo(
    () => splitFrontmatter(markdown),
    [markdown],
  );

  const extractedLinks = useMemo(
    () => extractLinksFromMarkdown(markdown),
    [markdown],
  );

  const wikilinksCount = useMemo(
    () => extractedLinks.filter((l) => l.linkType === 'wikilink').length,
    [extractedLinks],
  );

  const handleBodyChange = useCallback(
    (nextBody: string) => {
      setMarkdown(joinFrontmatter(frontmatterRaw, nextBody));
    },
    [frontmatterRaw],
  );

  const handleSaveToVault = useCallback(async () => {
    if (!vaultRoot) return;
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const meta = await vaultFs.writeTextFileAtomic(
        vaultRoot,
        noteRelPath,
        markdown,
        lastSha256,
      );
      setLastSha256(meta.sha256);
      setStatusMessage(
        `${ES_STRINGS.editor.savedPrefix} ${noteRelPath} (${meta.size} bytes)`,
      );
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      setErrorMessage(`${ES_STRINGS.editor.saveErrorPrefix} ${detail}`);
    } finally {
      setBusy(false);
    }
  }, [lastSha256, markdown, noteRelPath, vaultFs, vaultRoot]);

  const handleReopenFromVault = useCallback(async () => {
    if (!vaultRoot) return;
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await vaultFs.readTextFile(vaultRoot, noteRelPath);
      setMarkdown(res.content);
      setLastSha256(res.metadata.sha256);
      setStatusMessage(`${ES_STRINGS.editor.reopenedPrefix} ${res.relativePath}`);
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      setErrorMessage(`${ES_STRINGS.editor.openErrorPrefix} ${detail}`);
    } finally {
      setBusy(false);
    }
  }, [noteRelPath, vaultFs, vaultRoot]);

  const handleWikilinkClick = useCallback((link: ParsedWikilink) => {
    setClickedWikilink(`${link.target}${link.displayText ? ` (${link.displayText})` : ''}`);
  }, []);

  return (
    <section className="panel" aria-labelledby="editor-heading">
      <div className="panel-header">
        <h2 id="editor-heading">{ES_STRINGS.editor.heading}</h2>
        <div className="mode-tabs" role="tablist" aria-label={ES_STRINGS.editor.modeLabel}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'wysiwyg'}
            className={mode === 'wysiwyg' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setMode('wysiwyg')}
          >
            {ES_STRINGS.editor.modes.wysiwyg}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'raw'}
            className={mode === 'raw' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setMode('raw')}
          >
            {ES_STRINGS.editor.modes.raw}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'preview'}
            className={mode === 'preview' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setMode('preview')}
          >
            {ES_STRINGS.editor.modes.preview}
          </button>
        </div>
      </div>

      <p className="panel-description">{ES_STRINGS.editor.description}</p>

      <div className="editor-meta-bar">
        <span className="status-badge">
          {ES_STRINGS.editor.wikilinksDetected}: {wikilinksCount}
        </span>
        <span className="status-badge">
          {ES_STRINGS.editor.totalLinksDetected}: {extractedLinks.length}
        </span>
        {clickedWikilink ? (
          <span className="status-badge">
            {ES_STRINGS.editor.selectedWikilink}: {clickedWikilink}
          </span>
        ) : null}
      </div>

      {warning ? (
        <div role="status" className="alert-warning">
          {warning}
        </div>
      ) : null}

      {errorMessage ? (
        <div role="alert" className="alert-error">
          {errorMessage}
        </div>
      ) : null}

      {statusMessage ? <p className="state-note">{statusMessage}</p> : null}

      {mode === 'wysiwyg' ? (
        <MilkdownEditor value={body} onChange={handleBodyChange} />
      ) : null}

      {mode === 'raw' ? (
        <textarea
          className="raw-markdown-textarea"
          aria-label={ES_STRINGS.editor.rawAriaLabel}
          value={markdown}
          onChange={(e) => setMarkdown(e.target.value)}
          rows={16}
        />
      ) : null}

      {mode === 'preview' ? (
        <MarkdownPreview
          markdown={markdown}
          onWikilinkClick={handleWikilinkClick}
        />
      ) : null}

      {vaultRoot ? (
        <div className="search-form">
          <input
            type="text"
            className="search-input mono"
            value={noteRelPath}
            onChange={(e) => {
              setNoteRelPath(e.target.value);
              setLastSha256(undefined);
            }}
            aria-label={ES_STRINGS.editor.notePathLabel}
          />
          <button
            type="button"
            className="btn-primary"
            onClick={() => void handleSaveToVault()}
            disabled={busy}
          >
            {ES_STRINGS.editor.saveButton}
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => void handleReopenFromVault()}
            disabled={busy}
          >
            {ES_STRINGS.editor.reopenButton}
          </button>
        </div>
      ) : (
        <p className="state-note">{ES_STRINGS.editor.vaultHint}</p>
      )}
    </section>
  );
}
