export interface ParsedWikilink {
  raw: string;
  target: string;
  displayText: string | null;
  isPathBased: boolean;
}

export interface ExtractedLink {
  targetText: string;
  targetPath: string | null;
  displayText: string | null;
  linkType: 'wikilink' | 'markdown' | 'embed';
  lineNumber: number;
}

const SINGLE_WIKILINK_REGEX = /^\[\[([^[\]\r\n|]+?)(?:\|([^[\]\r\n]+?))?\]\]$/;
export const WIKILINK_GLOBAL_REGEX = /\[\[([^[\]\r\n|]+?)(?:\|([^[\]\r\n]+?))?\]\]/g;

export function parseWikilinkToken(raw: string): ParsedWikilink | null {
  const match = raw.match(SINGLE_WIKILINK_REGEX);
  if (!match) {
    return null;
  }
  const target = match[1].trim();
  if (!target) {
    return null;
  }
  const displayText = match[2] ? match[2].trim() : null;
  return {
    raw,
    target,
    displayText: displayText && displayText.length > 0 ? displayText : null,
    isPathBased: target.includes('/'),
  };
}

export function findWikilinksInText(text: string): ParsedWikilink[] {
  const results: ParsedWikilink[] = [];
  WIKILINK_GLOBAL_REGEX.lastIndex = 0;
  let match = WIKILINK_GLOBAL_REGEX.exec(text);
  while (match !== null) {
    const parsed = parseWikilinkToken(match[0]);
    if (parsed) {
      results.push(parsed);
    }
    match = WIKILINK_GLOBAL_REGEX.exec(text);
  }
  return results;
}

function unescapeWikilinksInSegment(segment: string, isTableRow: boolean): string {
  // Matches [[...]] even when remark-stringify escaped '[' or ']' with backslashes
  return segment.replace(
    /(?:\\?\[){2}([^\r\n]+?)(?:\\?\]){2}/g,
    (fullMatch, inner: string) => {
      // Avoid touching markdown link references like [[text]](url)
      const cleanedInner = isTableRow ? inner : inner.replace(/\\\|/g, '|');
      const candidate = `[[${cleanedInner.replace(/\\([[\]])/g, '$1')}]]`;
      const parsed = parseWikilinkToken(candidate);
      return parsed ? candidate : fullMatch;
    },
  );
}

function transformLineOutsideInlineCode(line: string): string {
  const trimmed = line.trimStart();
  const isTableRow = trimmed.startsWith('|');
  let out = '';
  let i = 0;
  let buffer = '';

  while (i < line.length) {
    if (line[i] === '`') {
      if (buffer.length > 0) {
        out += unescapeWikilinksInSegment(buffer, isTableRow);
        buffer = '';
      }

      // Count opening backtick fence length
      let tickCount = 0;
      while (i + tickCount < line.length && line[i + tickCount] === '`') {
        tickCount += 1;
      }
      const fence = '`'.repeat(tickCount);
      const closeIdx = line.indexOf(fence, i + tickCount);
      if (closeIdx === -1) {
        out += line.slice(i);
        i = line.length;
      } else {
        out += line.slice(i, closeIdx + tickCount);
        i = closeIdx + tickCount;
      }
    } else {
      buffer += line[i];
      i += 1;
    }
  }

  if (buffer.length > 0) {
    out += unescapeWikilinksInSegment(buffer, isTableRow);
  }

  return out;
}

/**
 * Restores [[Note]], [[folder/Note]], and [[Note|Alias]] syntax when Markdown
 * serializers (Remark / Milkdown) escape square brackets, while strictly
 * preserving fenced code blocks and inline code spans untouched.
 */
export function unescapeWikilinksOutsideCode(markdown: string): string {
  const lines = markdown.split('\n');
  let activeFenceChar: '`' | '~' | null = null;
  let activeFenceLen = 0;

  const transformed = lines.map((line) => {
    const trimmed = line.replace(/\r$/, '').trimStart();
    const fenceMatch = trimmed.match(/^(`{3,}|~{3,})/);

    if (activeFenceChar !== null) {
      if (
        fenceMatch &&
        fenceMatch[1][0] === activeFenceChar &&
        fenceMatch[1].length >= activeFenceLen &&
        trimmed.slice(fenceMatch[1].length).trim().length === 0
      ) {
        activeFenceChar = null;
        activeFenceLen = 0;
      }
      return line;
    }

    if (fenceMatch) {
      activeFenceChar = fenceMatch[1][0] as '`' | '~';
      activeFenceLen = fenceMatch[1].length;
      return line;
    }

    return transformLineOutsideInlineCode(line);
  });

  return transformed.join('\n');
}
