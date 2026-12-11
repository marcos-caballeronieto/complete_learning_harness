export interface FrontmatterSplitResult {
  frontmatterRaw: string | null;
  body: string;
  warning: string | null;
}

/**
 * Splits optional leading YAML frontmatter from a Markdown document while
 * preserving unknown keys verbatim. Malformed or unclosed frontmatter emits a
 * non-fatal Spanish warning and keeps the entire document editable as body.
 */
export function splitFrontmatter(rawMarkdown: string): FrontmatterSplitResult {
  const eol = rawMarkdown.startsWith('---\r\n') ? '\r\n' : '\n';
  const openPrefix = `---${eol}`;

  if (!rawMarkdown.startsWith(openPrefix)) {
    return {
      frontmatterRaw: null,
      body: rawMarkdown,
      warning: null,
    };
  }

  const afterOpen = rawMarkdown.slice(openPrefix.length);
  const lines = afterOpen.split(/\r?\n/);

  let closingLineIndex = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].trim() === '---') {
      closingLineIndex = i;
      break;
    }
  }

  if (closingLineIndex === -1) {
    return {
      frontmatterRaw: null,
      body: rawMarkdown,
      warning:
        'El encabezado YAML no está cerrado; se conservará todo el texto y se editará sin perder contenido.',
    };
  }

  const yamlLines = lines.slice(0, closingLineIndex);
  for (const rawLine of yamlLines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('- ')) {
      continue;
    }
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx <= 0) {
      return {
        frontmatterRaw: null,
        body: rawMarkdown,
        warning:
          'El encabezado YAML tiene un formato inválido; se conservará el texto completo sin perder contenido.',
      };
    }
  }

  // Reconstruct verbatim header including closing delimiter and trailing newline
  const match = rawMarkdown.match(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/);
  if (!match) {
    return {
      frontmatterRaw: null,
      body: rawMarkdown,
      warning:
        'El encabezado YAML no se pudo delimitar correctamente; se conservará el texto completo.',
    };
  }

  const frontmatterRaw = match[0];
  const body = rawMarkdown.slice(frontmatterRaw.length);

  return {
    frontmatterRaw,
    body,
    warning: null,
  };
}

export function joinFrontmatter(
  frontmatterRaw: string | null,
  body: string,
): string {
  if (!frontmatterRaw) {
    return body;
  }
  if (frontmatterRaw.endsWith('\n') || body.length === 0) {
    return `${frontmatterRaw}${body}`;
  }
  return `${frontmatterRaw}\n${body}`;
}
