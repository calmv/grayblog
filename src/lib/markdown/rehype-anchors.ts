import { h } from 'hastscript';
import { visit } from 'unist-util-visit';

type HastNode = {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
};

const TARGETS = new Set(['h2', 'h3', 'h4']);

export function rehypeAnchors() {
  return (tree: unknown) => {
    visit(tree as Parameters<typeof visit>[0], 'element', (rawNode) => {
      const node = rawNode as unknown as HastNode;
      if (!node.tagName || !TARGETS.has(node.tagName)) return;
      const id = node.properties?.id;
      if (typeof id !== 'string' || !id || id === 'footnote-label') return;

      node.children ??= [];
      node.children.push(
        h(
          'a',
          {
            href: `#${encodeURIComponent(id)}`,
            className: ['heading-anchor'],
            'data-heading-anchor': id,
            'data-pagefind-ignore': '',
            'aria-label': '复制本节链接',
            title: '复制本节链接',
          },
          '#',
        ) as unknown as HastNode,
      );
    });
  };
}
