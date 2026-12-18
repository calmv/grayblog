import type { APIRoute } from 'astro';

import { SITE } from '../../config';
import { renderMonoOg } from './[...slug].svg';

export const GET: APIRoute = () =>
  new Response(
    renderMonoOg({
      title: SITE.headline,
      subtitle: SITE.description,
      meta: SITE.url.replace(/^https?:\/\//, ''),
    }),
    { headers: { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'public, max-age=86400' } },
  );
