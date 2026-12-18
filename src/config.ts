export interface NavItem {
  href: string;
  label: string;
  match?: string[];
}

const envMap = (import.meta.env ?? {}) as Record<string, string | undefined>;
const env = (key: string, fallback: string): string => (envMap[key] ?? fallback).trim() || fallback;

export const SITE = {
  name: '且见',
  title: '且见',
  headline: '拣尽寒枝不肯栖',
  description: '春趟葳蕤，伏夏蝉鸣，秋北钦钦，冬雪咏絮。',
  author: '静',
  url: env('SITE_URL', 'https://blog.example.com'),
  lang: 'zh-CN',
  locale: 'zh_CN',
  pageSize: 12,
  outdatedDays: 365,
  since: 2026,
} as const;

export const NAV_ITEMS: readonly NavItem[] = [
  { href: '/writing/', label: '文章', match: ['/writing/'] },
  { href: '/notes/', label: '随记', match: ['/notes/'] },
  { href: '/craft/', label: '作品', match: ['/craft/'] },
  { href: '/about/', label: '关于', match: ['/about/'] },
];

export const LINKS = {
  github: 'https://github.com/calmv',
  email: env('SITE_EMAIL', 'mailto:hello@example.com'),
  rss: '/rss.xml',
} as const;

export const COMMENTS = {
  enabled: true,
  /** 在本地根目录 .env 中配置 COMMENTS_SERVER_URL（不会进入 GitHub） */
  serverURL: env('COMMENTS_SERVER_URL', 'https://comments.example.com'),
} as const;

export function isCommentsConfigured(): boolean {
  const url = COMMENTS.serverURL.trim();
  return COMMENTS.enabled && url.length > 0 && !url.includes('example.com');
}
