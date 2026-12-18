import { visit } from 'unist-util-visit';

type MdastNode = {
  type: string;
  name?: string;
  value?: string;
  attributes?: Record<string, string | null | undefined>;
  data?: {
    hName?: string;
    hProperties?: Record<string, unknown>;
    directiveLabel?: boolean | null;
  };
  children?: MdastNode[];
};

const TITLES: Record<string, string> = {
  note: '注',
  tip: '提示',
  warning: '留意',
  danger: '注意',
};

function readText(node: MdastNode): string {
  if (typeof node.value === 'string') return node.value;
  return (node.children ?? []).map(readText).join('');
}

export function remarkCallout() {
  return (tree: unknown) => {
    visit(tree as Parameters<typeof visit>[0], 'containerDirective', (rawNode) => {
      const node = rawNode as unknown as MdastNode;
      const type = node.name?.toLowerCase();
      if (!type || !(type in TITLES)) return;

      const children = node.children ?? [];
      let label = TITLES[type]!;
      let body = children;

      if (children[0]?.type === 'paragraph' && children[0].data?.directiveLabel) {
        label = readText(children[0]) || label;
        body = children.slice(1);
      } else if (node.attributes?.title) {
        label = node.attributes.title;
      }

      node.data = {
        ...node.data,
        hName: 'aside',
        hProperties: { className: ['callout'], 'data-callout': type },
      };

      node.children = [
        {
          type: 'paragraph',
          data: { hName: 'p', hProperties: { className: ['callout__title'] } },
          children: [{ type: 'text', value: label }],
        },
        {
          type: 'blockquote',
          data: { hName: 'div', hProperties: { className: ['callout__body'] } },
          children: body,
        },
      ];
    });
  };
}
