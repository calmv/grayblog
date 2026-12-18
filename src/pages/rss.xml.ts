import rss from '@astrojs/rss';
import type { APIRoute } from 'astro';

import { SITE } from '../config';
import { getPosts } from '../lib/posts';

export const GET: APIRoute = async (context) => {
  const posts = await getPosts();
  return rss({
    title: SITE.title,
    description: SITE.description,
    site: context.site ?? SITE.url,
    items: posts.map((post) => ({
      title: post.data.title,
      pubDate: post.data.publishDate,
      description: post.data.description,
      categories: [...new Set([post.data.category, ...post.data.tags])],
      link: `/writing/${post.id}/`,
    })),
    customData: `<language>${SITE.lang}</language>`,
  });
};
