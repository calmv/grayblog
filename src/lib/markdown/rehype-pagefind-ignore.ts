type HastNode = {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
};

const SKIP = new Set(['pre', 'table']);

export function rehypePagefindIgnore() {
  return (tree: unknown) => {
    const walk = (node: HastNode) => {
      if (node.type === 'element' && node.tagName) {
        const classes = Array.isArray(node.properties?.className)
          ? node.properties.className.map(String)
          : [];
        if (SKIP.has(node.tagName) || classes.includes('katex') || classes.includes('expressive-code')) {
          node.properties = { ...node.properties, 'data-pagefind-ignore': '' };
        }
      }
      node.children?.forEach(walk);
    };
    walk(tree as HastNode);
  };
}
