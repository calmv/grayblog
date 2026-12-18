#!/usr/bin/env node
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const isNote = args.includes('--note');
const isMdx = args.includes('--mdx');
const title = args.filter((a) => !a.startsWith('--')).join(' ').trim();

if (!title) {
  console.log('用法:');
  console.log('  npm run new -- "文章标题"         # 创建 Markdown 文章草稿');
  console.log('  npm run new -- --mdx "文章标题"   # 创建 MDX 文章草稿');
  console.log('  npm run new -- --note "短标识"    # 创建随记');
  process.exit(1);
}

const now = new Date();
const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
const slug = title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || `post-${Date.now()}`;

if (isNote) {
  const dir = resolve('src/content/notes');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${dateStr}-${slug}.md`);
  if (existsSync(file)) {
    console.error(`已存在: ${file}`);
    process.exit(1);
  }
  writeFileSync(file, `---\npublishDate: ${dateStr}\ntags:\n  - 日常\n---\n\n在这里记下几句话。\n`, 'utf8');
  console.log(`已创建随记: ${file}`);
  process.exit(0);
}

const dir = resolve('src/content/writing');
mkdirSync(dir, { recursive: true });
const file = join(dir, `${slug}.${isMdx ? 'mdx' : 'md'}`);
if (existsSync(file)) {
  console.error(`已存在: ${file}`);
  process.exit(1);
}

writeFileSync(
  file,
  `---\ntitle: ${title}\ndescription: 一句话摘要。\npublishDate: ${dateStr}\ncategory: 随笔\ntags:\n  - 随笔\ndraft: true\n---\n\n在这里开始写作。\n`,
  'utf8',
);
console.log(`已创建草稿: ${file}`);
