import type { APIRoute } from 'astro';

import { SITE } from '../../config';
import { formatDate } from '../../lib/date';
import { getPosts, type Post } from '../../lib/posts';

const esc = (v: string) =>
  v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');

function wrapLines(text: string, maxUnits = 19): string[] {
  const lines: string[] = [];
  let cur = '';
  let units = 0;
  for (const ch of text) {
    const w = /[\u2e80-\uffff]/.test(ch) ? 1 : 0.55;
    if (units + w > maxUnits && cur) {
      lines.push(cur.trim());
      cur = ch;
      units = w;
      if (lines.length === 2) break;
    } else {
      cur += ch;
      units += w;
    }
  }
  if (cur.trim()) lines.push(cur.trim());
  return lines.slice(0, 3);
}

export function renderMonoOg(opts: { title: string; subtitle: string; meta: string }) {
  const lines = wrapLines(opts.title, 18);
  const titleSvg = lines
    .map(
      (line, idx) =>
        `<text x="96" y="${258 + idx * 72}" font-size="50" font-weight="500" fill="#171717" font-family="'PingFang SC', 'Helvetica Neue', sans-serif">${esc(line)}</text>`,
    )
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#fcfcfc"/>
  <text x="96" y="112" font-size="22" font-weight="500" fill="#171717" font-family="'PingFang SC', sans-serif">${esc(SITE.name)}</text>
  <line x1="96" y1="142" x2="1104" y2="142" stroke="#171717" stroke-opacity="0.08" stroke-width="1"/>
  ${titleSvg}
  <text x="96" y="486" font-size="22" fill="#737373" font-family="'PingFang SC', sans-serif">${esc(opts.subtitle.slice(0, 46))}</text>
  <line x1="96" y1="526" x2="1104" y2="526" stroke="#171717" stroke-opacity="0.08" stroke-width="1"/>
  <text x="96" y="564" font-size="18" fill="#888888" font-family="monospace">${esc(opts.meta)}</text>
</svg>`;
}

export async function getStaticPaths() {
  const posts = await getPosts();
  return posts.map((post) => ({ params: { slug: post.id }, props: { post } }));
}

export const GET: APIRoute = ({ props }) => {
  const post = props.post as Post;
  return new Response(
    renderMonoOg({
      title: post.data.title,
      subtitle: post.data.description,
      meta: `${formatDate(post.data.publishDate)}  ·  ${post.data.category}`,
    }),
    { headers: { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'public, max-age=86400' } },
  );
};
