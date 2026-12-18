import type { APIRoute } from 'astro';

import { SITE } from '../config';
import { getPosts } from '../lib/posts';
import { getAllSeries, getAllTags } from '../lib/taxonomy';

interface UrlItem {
  loc: string;
  lastmod?: string;
  priority: string;
}

const esc = (v: string) =>
  v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');

export const GET: APIRoute = async ({ site }) => {
  const base = site ?? new URL(SITE.url);
  const posts = await getPosts();
  const tags = getAllTags(posts);
  const series = getAllSeries(posts);
  const latest = posts[0] ? (posts[0].data.updatedDate ?? posts[0].data.publishDate).toISOString() : undefined;

  const totalPages = Math.max(1, Math.ceil(posts.length / SITE.pageSize));
  const pageEntries: UrlItem[] = Array.from({ length: Math.max(0, totalPages - 1) }, (_, idx) => ({
    loc: new URL(`/writing/page/${idx + 2}/`, base).href,
    priority: '0.5',
  }));

  const entries: UrlItem[] = [
    { loc: new URL('/', base).href, lastmod: latest, priority: '1.0' },
    { loc: new URL('/writing/', base).href, lastmod: latest, priority: '0.9' },
    ...pageEntries,
    { loc: new URL('/writing/archive/', base).href, priority: '0.6' },
    { loc: new URL('/writing/series/', base).href, priority: '0.6' },
    { loc: new URL('/writing/tags/', base).href, priority: '0.5' },
    { loc: new URL('/notes/', base).href, priority: '0.7' },
    { loc: new URL('/craft/', base).href, priority: '0.6' },
    { loc: new URL('/about/', base).href, priority: '0.5' },
    ...posts.map((post) => ({
      loc: new URL(`/writing/${post.id}/`, base).href,
      lastmod: (post.data.updatedDate ?? post.data.publishDate).toISOString(),
      priority: '0.8',
    })),
    ...series.map((s) => ({
      loc: new URL(`/writing/series/${s.slug}/`, base).href,
      lastmod: s.latestDate.toISOString(),
      priority: '0.6',
    })),
    ...tags.map((t) => ({
      loc: new URL(`/writing/tags/${t.slug}/`, base).href,
      priority: '0.3',
    })),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries
  .map((e) => `  <url><loc>${esc(e.loc)}</loc>${e.lastmod ? `<lastmod>${e.lastmod}</lastmod>` : ''}<priority>${e.priority}</priority></url>`)
  .join('\n')}
</urlset>
`;

  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
