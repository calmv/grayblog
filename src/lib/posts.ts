import { getCollection, type CollectionEntry } from 'astro:content';

export type Post = CollectionEntry<'writing'>;
export type Note = CollectionEntry<'notes'>;
export type Project = CollectionEntry<'craft'>;

export interface Heading {
  depth: number;
  slug: string;
  text: string;
}

export interface ReadingMetrics {
  words: number;
  minutes: number;
}

const CJK_RE = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g;
const STRIP_MD = /```[\s\S]*?```|`[^`]*`|!\[[^\]]*\]\([^)]*\)|\[([^\]]+)\]\([^)]*\)|^import\s.+$/gm;

export async function getPosts(): Promise<Post[]> {
  const posts = await getCollection('writing', ({ data }) => import.meta.env.DEV || !data.draft);
  return posts.sort((a, b) => b.data.publishDate.getTime() - a.data.publishDate.getTime());
}

export function sortPinnedFirst(posts: Post[]): Post[] {
  return [...posts].sort((a, b) => {
    if (a.data.pinned !== b.data.pinned) return a.data.pinned ? -1 : 1;
    return b.data.publishDate.getTime() - a.data.publishDate.getTime();
  });
}

export function groupPostsByYear(posts: Post[]): Array<{ year: number; posts: Post[] }> {
  const map = new Map<number, Post[]>();
  for (const post of posts) {
    const year = post.data.publishDate.getFullYear();
    const list = map.get(year) ?? [];
    list.push(post);
    map.set(year, list);
  }
  return [...map.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([year, items]) => ({ year, posts: items }));
}

export async function getNotes(): Promise<Note[]> {
  const notes = await getCollection('notes', ({ data }) => import.meta.env.DEV || !data.draft);
  return notes.sort((a, b) => b.data.publishDate.getTime() - a.data.publishDate.getTime());
}

export async function getProjects(): Promise<Project[]> {
  const items = await getCollection('craft');
  return items.sort((a, b) => b.data.year - a.data.year);
}

export function getReadingMetrics(body?: string): ReadingMetrics {
  const cleaned = (body ?? '').replace(STRIP_MD, '$1 ');
  const cjk = (cleaned.match(CJK_RE) ?? []).length;
  const latin = (cleaned.replace(CJK_RE, ' ').match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) ?? []).length;
  return {
    words: cjk + latin,
    minutes: Math.max(1, Math.ceil(cjk / 380 + latin / 200)),
  };
}
