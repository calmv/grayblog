import type { Post } from './posts';

export interface TermCount {
  name: string;
  slug: string;
  count: number;
}

export interface SeriesItem {
  name: string;
  slug: string;
  posts: Post[];
  latestDate: Date;
}

export function toSlug(value: string): string {
  return (
    value
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-+|-+$/g, '') || 'item'
  );
}

export function getAllTags(posts: Post[]): TermCount[] {
  const counts = new Map<string, number>();
  for (const post of posts) {
    for (const tag of post.data.tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, slug: toSlug(name), count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'));
}

export function getAllSeries(posts: Post[]): SeriesItem[] {
  const map = new Map<string, Post[]>();
  for (const post of posts) {
    const name = post.data.series?.trim();
    if (!name) continue;
    const list = map.get(name) ?? [];
    list.push(post);
    map.set(name, list);
  }

  return [...map.entries()]
    .map(([name, items]) => {
      const ordered = [...items].sort((a, b) => {
        const oa = a.data.seriesOrder ?? Number.MAX_SAFE_INTEGER;
        const ob = b.data.seriesOrder ?? Number.MAX_SAFE_INTEGER;
        return oa !== ob ? oa - ob : a.data.publishDate.getTime() - b.data.publishDate.getTime();
      });
      const latestDate = ordered.reduce(
        (acc, item) => (item.data.publishDate > acc ? item.data.publishDate : acc),
        ordered[0]!.data.publishDate,
      );
      return { name, slug: toSlug(name), posts: ordered, latestDate };
    })
    .sort((a, b) => b.latestDate.getTime() - a.latestDate.getTime());
}

export function getSeriesForPost(post: Post, allPosts: Post[]): SeriesItem | undefined {
  const name = post.data.series?.trim();
  return name ? getAllSeries(allPosts).find((s) => s.name === name) : undefined;
}
