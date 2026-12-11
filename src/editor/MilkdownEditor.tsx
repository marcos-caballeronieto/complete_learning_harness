import { useEffect, useRef } from 'react';
import { Editor, defaultValueCtx, rootCtx } from '@milkdown/kit/core';
import { listener, listenerCtx } from '@milkdown/kit/plugin/listener';
import { commonmark } from '@milkdown/kit/preset/commonmark';
import { gfm } from '@milkdown/kit/preset/gfm';
import { getMarkdown, replaceAll } from '@milkdown/kit/utils';
import '@milkdown/kit/prose/tables/style/tables.css';
import '@milkdown/kit/prose/view/style/prosemirror.css';
import { Milkdown, MilkdownProvider, useEditor } from '@milkdown/react';
import { unescapeWikilinksOutsideCode } from './wikilinks';

export interface MilkdownEditorProps {
  value: string;
  onChange: (nextBody: string) => void;
}

function MilkdownInner({ value, onChange }: MilkdownEditorProps) {
  const latestOnChangeRef = useRef(onChange);
  latestOnChangeRef.current = onChange;

  const initialValueRef = useRef(value);
  const lastKnownMarkdownRef = useRef(value);

  const { get } = useEditor((root) =>
    Editor.make()
      .config((ctx) => {
        ctx.set(rootCtx, root);
        ctx.set(defaultValueCtx, initialValueRef.current);
        ctx.get(listenerCtx).markdownUpdated((_ctx, markdown, prevMarkdown) => {
          if (markdown === prevMarkdown) return;
          const restored = unescapeWikilinksOutsideCode(markdown);
          lastKnownMarkdownRef.current = restored;
          latestOnChangeRef.current(restored);
        });
      })
      .use(commonmark)
      .use(gfm)
      .use(listener),
  );

  useEffect(() => {
    const editor = get();
    if (!editor) return;
    if (value !== lastKnownMarkdownRef.current) {
      lastKnownMarkdownRef.current = value;
      editor.action(replaceAll(value));
    }
  }, [get, value]);

  return <Milkdown />;
}

export function MilkdownEditor({ value, onChange }: MilkdownEditorProps) {
  return (
    <div className="milkdown-host" data-testid="milkdown-editor">
      <MilkdownProvider>
        <MilkdownInner value={value} onChange={onChange} />
      </MilkdownProvider>
    </div>
  );
}

/**
 * Loads a Markdown body into a real Milkdown (ProseMirror + CommonMark + GFM)
 * instance, serializes it back to Markdown, and restores unescaped Wikilinks.
 */
export async function roundTripThroughMilkdown(markdownBody: string): Promise<string> {
  const host = document.createElement('div');
  document.body.appendChild(host);

  let editor: Editor | null = null;
  try {
    editor = await Editor.make()
      .config((ctx) => {
        ctx.set(rootCtx, host);
        ctx.set(defaultValueCtx, markdownBody);
      })
      .use(commonmark)
      .use(gfm)
      .create();

    const serialized = editor.action(getMarkdown());
    return unescapeWikilinksOutsideCode(serialized);
  } finally {
    if (editor) {
      await editor.destroy();
    }
    host.remove();
  }
}
