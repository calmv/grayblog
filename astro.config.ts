import { unified } from '@astrojs/markdown-remark';
import mdx from '@astrojs/mdx';
import tailwindcss from '@tailwindcss/vite';
import expressiveCode from 'astro-expressive-code';
import { defineConfig } from 'astro/config';
import rehypeKatex from 'rehype-katex';
import remarkDirective from 'remark-directive';
import remarkMath from 'remark-math';
import { loadEnv } from 'vite';

import { SITE } from './src/config';
import { rehypeAnchors } from './src/lib/markdown/rehype-anchors';
import { rehypePagefindIgnore } from './src/lib/markdown/rehype-pagefind-ignore';
import { remarkCallout } from './src/lib/markdown/remark-callout';

const { SITE_URL } = loadEnv(import.meta.env?.MODE ?? 'production', '.', '');

export default defineConfig({
  site: SITE_URL?.trim() || SITE.url,
  trailingSlash: 'always',
  prefetch: {
    prefetchAll: true,
    defaultStrategy: 'hover',
  },
  integrations: [
    expressiveCode({
      themes: ['min-light', 'min-dark'],
      themeCssSelector: (theme) => (theme.type === 'dark' ? '.dark' : ':root:not(.dark)'),
      useDarkModeMediaQuery: false,
      emitExternalStylesheet: false,
      defaultProps: {
        wrap: true,
      },
      styleOverrides: {
        borderRadius: '0.5rem',
        borderWidth: '1px',
        borderColor: 'var(--border)',
        codeBackground: 'var(--bg-subtle)',
        codeFontFamily: 'var(--font-mono)',
        codeFontSize: '0.8125rem',
        codeLineHeight: '1.7',
        uiFontFamily: 'var(--font-sans)',
        textMarkers: {
          markBackground: 'var(--bg-hover)',
          markBorderColor: 'var(--ink-muted)',
          insBackground: 'var(--bg-hover)',
          insBorderColor: 'var(--ink)',
          insDiffIndicatorColor: 'var(--ink)',
          delBackground: 'var(--bg-subtle)',
          delBorderColor: 'var(--ink-faint)',
          delDiffIndicatorColor: 'var(--ink-faint)',
        },
        frames: {
          shadowColor: 'transparent',
          frameBoxShadowCssValue: 'none',
          editorBackground: 'var(--bg-subtle)',
          editorTabBarBackground: 'var(--bg-subtle)',
          editorActiveTabBackground: 'var(--bg-elevated)',
          editorTabBarBorderBottomColor: 'var(--border)',
          terminalBackground: 'var(--bg-subtle)',
          terminalTitlebarBackground: 'var(--bg-subtle)',
          terminalTitlebarBorderBottomColor: 'var(--border)',
          inlineButtonForeground: 'var(--ink-muted)',
          inlineButtonBorder: 'var(--border-strong)',
          inlineButtonBackground: 'var(--bg-elevated)',
          tooltipSuccessBackground: 'var(--ink)',
          tooltipSuccessForeground: 'var(--bg)',
        },
      },
    }),
    mdx(),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
  markdown: {
    processor: unified({
      remarkPlugins: [remarkDirective, remarkCallout, remarkMath],
      rehypePlugins: [rehypeKatex, rehypeAnchors, rehypePagefindIgnore],
      remarkRehype: {
        footnoteLabel: '注记',
        footnoteBackLabel: '返回正文',
      },
    }),
  },
});
