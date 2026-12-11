import type { ReactNode } from 'react';
import type { Content, PhrasingContent, Root, TableRow } from 'mdast';
import { splitFrontmatter } from './frontmatter';
import { parseMarkdownAst } from './markdownPipeline';
import { WIKILINK_GLOBAL_REGEX, parseWikilinkToken, type ParsedWikilink } from './wikilinks';

export interface MarkdownPreviewProps {
  markdown: string;
  onWikilinkClick?: (link: ParsedWikilink) => void;
}

function renderTextWithWikilinks(
  text: string,
  keyPrefix: string,
  onWikilinkClick?: (link: ParsedWikilink) => void,
): ReactNode[] {
  const nodes: ReactNode[] = [];
  WIKILINK_GLOBAL_REGEX.lastIndex = 0;
  let lastIndex = 0;
  let match = WIKILINK_GLOBAL_REGEX.exec(text);
  let partIdx = 0;

  while (match !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const parsed = parseWikilinkToken(match[0]);
    if (parsed) {
      nodes.push(
        <button
          key={`${keyPrefix}-wl-${partIdx}`}
          type="button"
          className="wikilink-chip"
          data-wikilink-raw={parsed.raw}
          onClick={() => onWikilinkClick?.(parsed)}
        >
          {parsed.displayText ?? parsed.target}
        </button>,
      );
    } else {
      nodes.push(match[0]);
    }
    lastIndex = match.index + match[0].length;
    partIdx += 1;
    match = WIKILINK_GLOBAL_REGEX.exec(text);
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function renderPhrasing(
  nodes: PhrasingContent[],
  keyPrefix: string,
  onWikilinkClick?: (link: ParsedWikilink) => void,
): ReactNode[] {
  return nodes.map((node, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (node.type) {
      case 'text':
        return (
          <span key={key}>
            {renderTextWithWikilinks(node.value, key, onWikilinkClick)}
          </span>
        );
      case 'strong':
        return (
          <strong key={key}>
            {renderPhrasing(node.children, key, onWikilinkClick)}
          </strong>
        );
      case 'emphasis':
        return (
          <em key={key}>
            {renderPhrasing(node.children, key, onWikilinkClick)}
          </em>
        );
      case 'delete':
        return (
          <del key={key}>
            {renderPhrasing(node.children, key, onWikilinkClick)}
          </del>
        );
      case 'inlineCode':
        return <code key={key}>{node.value}</code>;
      case 'link':
        return (
          <a
            key={key}
            href={node.url}
            onClick={(e) => e.preventDefault()}
            title={node.url}
          >
            {renderPhrasing(node.children, key, onWikilinkClick)}
          </a>
        );
      case 'image':
        return (
          <span key={key} className="preview-embed-chip" data-embed-src={node.url}>
            🖼 {node.alt || node.url} ({node.url})
          </span>
        );
      case 'break':
        return <br key={key} />;
      default:
        return null;
    }
  });
}

function renderTableRow(
  row: TableRow,
  rowIndex: number,
  keyPrefix: string,
  onWikilinkClick?: (link: ParsedWikilink) => void,
): ReactNode {
  const isHeader = rowIndex === 0;
  return (
    <tr key={keyPrefix}>
      {row.children.map((cell, colIdx) => {
        const key = `${keyPrefix}-c-${colIdx}`;
        const content = renderPhrasing(cell.children, key, onWikilinkClick);
        return isHeader ? <th key={key}>{content}</th> : <td key={key}>{content}</td>;
      })}
    </tr>
  );
}

function renderBlock(
  node: Content,
  key: string,
  onWikilinkClick?: (link: ParsedWikilink) => void,
): ReactNode {
  switch (node.type) {
    case 'heading': {
      const children = renderPhrasing(node.children, key, onWikilinkClick);
      switch (node.depth) {
        case 1:
          return <h1 key={key}>{children}</h1>;
        case 2:
          return <h2 key={key}>{children}</h2>;
        case 3:
          return <h3 key={key}>{children}</h3>;
        case 4:
          return <h4 key={key}>{children}</h4>;
        case 5:
          return <h5 key={key}>{children}</h5>;
        default:
          return <h6 key={key}>{children}</h6>;
      }
    }
    case 'paragraph':
      return <p key={key}>{renderPhrasing(node.children, key, onWikilinkClick)}</p>;
    case 'blockquote':
      return (
        <blockquote key={key}>
          {node.children.map((child, idx) =>
            renderBlock(child, `${key}-bq-${idx}`, onWikilinkClick),
          )}
        </blockquote>
      );
    case 'code':
      return (
        <pre key={key} data-lang={node.lang ?? ''}>
          <code>{node.value}</code>
        </pre>
      );
    case 'list': {
      const items = node.children.map((item, idx) => (
        <li key={`${key}-li-${idx}`}>
          {typeof item.checked === 'boolean' ? (
            <input type="checkbox" checked={item.checked} readOnly />
          ) : null}
          {item.children.map((child, cIdx) =>
            renderBlock(child, `${key}-li-${idx}-${cIdx}`, onWikilinkClick),
          )}
        </li>
      ));
      return node.ordered ? <ol key={key}>{items}</ol> : <ul key={key}>{items}</ul>;
    }
    case 'table': {
      const [headerRow, ...bodyRows] = node.children;
      return (
        <table key={key} className="preview-table">
          {headerRow ? (
            <thead>
              {renderTableRow(headerRow, 0, `${key}-h`, onWikilinkClick)}
            </thead>
          ) : null}
          {bodyRows.length > 0 ? (
            <tbody>
              {bodyRows.map((row, rIdx) =>
                renderTableRow(row, rIdx + 1, `${key}-r-${rIdx}`, onWikilinkClick),
              )}
            </tbody>
          ) : null}
        </table>
      );
    }
    case 'thematicBreak':
      return <hr key={key} />;
    default:
      return null;
  }
}

export function MarkdownPreview({ markdown, onWikilinkClick }: MarkdownPreviewProps) {
  const { frontmatterRaw, body, warning } = splitFrontmatter(markdown);
  const ast: Root = parseMarkdownAst(body);

  return (
    <div className="markdown-preview" data-testid="markdown-preview">
      {warning ? (
        <div role="status" className="alert-warning">
          {warning}
        </div>
      ) : null}

      {frontmatterRaw ? (
        <details className="frontmatter-preview">
          <summary>Metadatos YAML (conservados sin cambios)</summary>
          <pre>{frontmatterRaw.trimEnd()}</pre>
        </details>
      ) : null}

      {ast.children.map((node, idx) =>
        renderBlock(node, `blk-${idx}`, onWikilinkClick),
      )}
    </div>
  );
}
