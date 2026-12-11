import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ES_STRINGS } from '../i18n/es';
import { createNodePlatformAdapters } from '../platform/node';
import { EditorPocPanel } from './EditorPocPanel';
import { roundTripThroughMilkdown } from './MilkdownEditor';
import { joinFrontmatter, splitFrontmatter } from './frontmatter';
import { extractLinksFromMarkdown, parseMarkdownAst } from './markdownPipeline';

const REPRESENTATIVE_NOTE = `---
category: estudio
tags:
  - español
  - sintaxis
confidentiality: public
custom_field: conservar-siempre
---

# Título principal

## Subtítulo con formato

Texto con **negrita**, *cursiva* y ~~tachado~~.

> Cita de referencia en español.

- Elemento uno con [[Nota destino]]
- Elemento dos con [[carpeta/Subnota]]
- Elemento tres con [[Nota destino|Texto visible]]

1. Primer punto ordenado
2. Segundo punto ordenado

\`\`\`ts
// No debe convertirse en enlace: [[no-enlace]]
const raw = '[[tampoco]]';
\`\`\`

Código en línea \`[[literal]]\` y enlace [Manual](./adjuntos/manual.pdf).

![Esquema](./adjuntos/esquema.png)

| Columna | Valor |
| --- | --- |
| Enlace | [[Nota destino]] |
| Estado | Activo |
`;

describe('Markdown editor & Wikilinks POC (FR-11, FR-12, FR-13, FR-14, FR-15, FR-30, NFR-06)', () => {
  let tempRoot: string;
  let vaultDir: string;
  let appStateDir: string;

  beforeEach(async () => {
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'clh-editor-poc-'));
    vaultDir = path.join(tempRoot, 'vault');
    appStateDir = path.join(tempRoot, 'app-state');
  });

  afterEach(async () => {
    await fs.rm(tempRoot, { recursive: true, force: true });
  });

  it('FR-11, FR-12, FR-13: round-trips representative Markdown and Wikilinks through real Milkdown without escaping', async () => {
    const split = splitFrontmatter(REPRESENTATIVE_NOTE);
    expect(split.warning).toBeNull();
    expect(split.frontmatterRaw).toContain('custom_field: conservar-siempre');

    const milkdownBody = await roundTripThroughMilkdown(split.body);
    const rejoined = joinFrontmatter(split.frontmatterRaw, milkdownBody);

    // YAML frontmatter with custom keys survives verbatim
    expect(rejoined).toContain('custom_field: conservar-siempre');

    // All three Wikilink formats survive unescaped
    expect(rejoined).toContain('[[Nota destino]]');
    expect(rejoined).toContain('[[carpeta/Subnota]]');
    expect(rejoined).toContain('[[Nota destino|Texto visible]]');
    expect(rejoined).not.toContain('\\[\\[Nota destino');
    expect(rejoined).not.toContain('\\[\\[carpeta/Subnota');

    // Code blocks & inline code stay intact
    expect(rejoined).toContain('[[no-enlace]]');
    expect(rejoined).toContain('`[[literal]]`');

    // Supported Markdown structures survive
    expect(rejoined).toContain('# Título principal');
    expect(rejoined).toContain('## Subtítulo con formato');
    expect(rejoined).toContain('**negrita**');
    expect(rejoined).toContain('Cita de referencia en español.');
    expect(rejoined).toContain('[Manual](./adjuntos/manual.pdf)');
    expect(rejoined).toContain('![Esquema](./adjuntos/esquema.png)');

    const ast = parseMarkdownAst(milkdownBody);
    const nodeTypes = new Set(ast.children.map((n) => n.type));
    expect(nodeTypes.has('heading')).toBe(true);
    expect(nodeTypes.has('blockquote')).toBe(true);
    expect(nodeTypes.has('list')).toBe(true);
    expect(nodeTypes.has('code')).toBe(true);
    expect(nodeTypes.has('table')).toBe(true);
  });

  it('FR-14, FR-15, FR-30, NFR-06: writes Milkdown output to disk and reopens identically from vault', async () => {
    const { vaultFs } = createNodePlatformAdapters(appStateDir);
    await vaultFs.validateVaultPath(vaultDir, { createIfMissing: true });

    const split = splitFrontmatter(REPRESENTATIVE_NOTE);
    const milkdownBody = await roundTripThroughMilkdown(split.body);
    const finalDoc = joinFrontmatter(split.frontmatterRaw, milkdownBody);

    const writtenMeta = await vaultFs.writeTextFileAtomic(
      vaultDir,
      'Estudio/Prueba completa.md',
      finalDoc,
    );
    const reopened = await vaultFs.readTextFile(
      vaultDir,
      'Estudio/Prueba completa.md',
    );

    expect(reopened.content).toBe(finalDoc);
    expect(reopened.metadata.sha256).toBe(writtenMeta.sha256);

    // UTF-8 without BOM check
    const rawBytes = await fs.readFile(
      path.join(vaultDir, 'Estudio', 'Prueba completa.md'),
    );
    expect(Array.from(rawBytes.subarray(0, 3))).not.toEqual([0xef, 0xbb, 0xbf]);

    const links = extractLinksFromMarkdown(reopened.content);
    const wikilinks = links.filter((l) => l.linkType === 'wikilink');
    const mdLinks = links.filter((l) => l.linkType === 'markdown');
    const embeds = links.filter((l) => l.linkType === 'embed');

    // [[no-enlace]] and `[[literal]]` inside code must NOT be extracted as links
    expect(wikilinks.map((w) => w.targetText)).toEqual([
      'Nota destino',
      'carpeta/Subnota',
      'Nota destino',
      'Nota destino',
    ]);
    expect(wikilinks[1].targetPath).toBe('carpeta/Subnota');
    expect(wikilinks[2].displayText).toBe('Texto visible');
    expect(mdLinks).toHaveLength(1);
    expect(mdLinks[0].targetPath).toBe('./adjuntos/manual.pdf');
    expect(embeds).toHaveLength(1);
    expect(embeds[0].targetPath).toBe('./adjuntos/esquema.png');
  });

  it('emits a non-fatal Spanish warning on malformed frontmatter and preserves body and Wikilinks', () => {
    const malformed = `---
sin_cierre: true
linea invalida sin dos puntos

# Nota recuperable

Enlace a [[Nota válida]].
`;
    const split = splitFrontmatter(malformed);
    expect(split.frontmatterRaw).toBeNull();
    expect(split.warning).toContain('YAML');
    expect(split.body).toBe(malformed);

    const links = extractLinksFromMarkdown(malformed);
    expect(links.some((l) => l.targetText === 'Nota válida')).toBe(true);
  });

  it('preserves Wikilinks across WYSIWYG, Raw Markdown, and Preview mode switches', async () => {
    const { vaultFs } = createNodePlatformAdapters(appStateDir);

    render(
      <EditorPocPanel
        vaultRoot={null}
        vaultFs={vaultFs}
        initialMarkdown="# Nota inicial\n\nTexto con [[Nota base]].\n"
      />,
    );

    // Default WYSIWYG Milkdown mode mounts cleanly
    expect(screen.getByTestId('milkdown-editor')).toBeInTheDocument();

    // Switch to Raw Markdown and add an alias Wikilink
    fireEvent.click(
      screen.getByRole('tab', { name: ES_STRINGS.editor.modes.raw }),
    );
    const textarea = screen.getByLabelText(
      ES_STRINGS.editor.rawAriaLabel,
    ) as HTMLTextAreaElement;
    expect(textarea.value).toContain('[[Nota base]]');

    fireEvent.change(textarea, {
      target: {
        value: '# Nota inicial\n\nTexto con [[Nota base]] y [[Nueva nota|Alias]].\n',
      },
    });

    // Switch to Preview and verify Wikilink chips render and respond to click
    fireEvent.click(
      screen.getByRole('tab', { name: ES_STRINGS.editor.modes.preview }),
    );
    const preview = screen.getByTestId('markdown-preview');
    expect(preview).toBeInTheDocument();

    const aliasChip = screen.getByRole('button', { name: 'Alias' });
    expect(aliasChip).toHaveAttribute(
      'data-wikilink-raw',
      '[[Nueva nota|Alias]]',
    );
    fireEvent.click(aliasChip);
    expect(
      screen.getByText(/Wikilink pulsado: Nueva nota \(Alias\)/),
    ).toBeInTheDocument();

    // Switch back to Raw Markdown and confirm Wikilink syntax remained verbatim
    fireEvent.click(
      screen.getByRole('tab', { name: ES_STRINGS.editor.modes.raw }),
    );
    const textareaAfter = screen.getByLabelText(
      ES_STRINGS.editor.rawAriaLabel,
    ) as HTMLTextAreaElement;
    expect(textareaAfter.value).toContain('[[Nota base]]');
    expect(textareaAfter.value).toContain('[[Nueva nota|Alias]]');

    // Switch back to WYSIWYG Milkdown cleanly
    fireEvent.click(
      screen.getByRole('tab', { name: ES_STRINGS.editor.modes.wysiwyg }),
    );
    expect(screen.getByTestId('milkdown-editor')).toBeInTheDocument();
  });
});
