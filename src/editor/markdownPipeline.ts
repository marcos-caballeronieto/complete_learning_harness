import type { PhrasingContent, Root } from 'mdast';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkStringify from 'remark-stringify';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';
import { splitFrontmatter } from './frontmatter';
import {
  findWikilinksInText,
  unescapeWikilinksOutsideCode,
  type ExtractedLink,
} from './wikilinks';

export function parseMarkdownAst(markdownBody: string): Root {
  return unified().use(remarkParse).use(remarkGfm).parse(markdownBody) as Root;
}

export function serializeMarkdownAst(ast: Root): string {
  const serialized = unified()
    .use(remarkGfm)
    .use(remarkStringify)
    .stringify(ast);
  return unescapeWikilinksOutsideCode(serialized);
}

function collectPlainText(children: PhrasingContent[]): string {
  let out = '';
  for (const child of children) {
    if ('value' in child && typeof child.value === 'string') {
      out += child.value;
    } else if ('children' in child && Array.isArray(child.children)) {
      out += collectPlainText(child.children as PhrasingContent[]);
    }
  }
  return out;
}

export function extractLinksFromMarkdown(rawMarkdown: string): ExtractedLink[] {
  const { frontmatterRaw, body } = splitFrontmatter(rawMarkdown);
  const lineOffset = frontmatterRaw
    ? frontmatterRaw.split(/\r?\n/).length - 1
    : 0;
  const ast = parseMarkdownAst(body);
  const links: ExtractedLink[] = [];

  visit(ast, (node) => {
    const lineNumber = (node.position?.start?.line ?? 1) + lineOffset;

    if (node.type === 'text') {
      const wikilinks = findWikilinksInText(node.value);
      for (const wl of wikilinks) {
        links.push({
          targetText: wl.target,
          targetPath: wl.isPathBased ? wl.target : null,
          displayText: wl.displayText,
          linkType: 'wikilink',
          lineNumber,
        });
      }
    } else if (node.type === 'link') {
      const label = collectPlainText(node.children);
      links.push({
        targetText: label || node.url,
        targetPath: node.url,
        displayText: label || null,
        linkType: 'markdown',
        lineNumber,
      });
    } else if (node.type === 'image') {
      links.push({
        targetText: node.alt || node.url,
        targetPath: node.url,
        displayText: node.alt || null,
        linkType: 'embed',
        lineNumber,
      });
    }
  });

  return links;
}
