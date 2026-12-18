# GrayBlog — 极简建筑单色个人博客

基于 **Astro 7.5** + **Node.js 26 LTS** + **Tailwind CSS 4** 构建的极简、内敛、纯静态个人博客。以纸白（`#FCFCFC`）与哑黑（`#111111`）建筑单色排印为核心，搭配 `736px` 聚焦单栏、四季昼夜 8 景克制实时动态背景与低噪声微交互。

> **运维模式**：**本地直接构建并推送到 VPS**（一条命令 `npm run deploy`，数秒上线）；GitHub 仅作为项目源码仓库与版本历史备份，不经过第三方 CI 中转。

---

## 核心特性

- **纯粹黑白灰排印**：`Geist Variable` + 现代中文无衬线 + `Geist Mono Variable` 等宽数字，辅以少量 `Newsreader` 斜体点缀；正文 `15px`、文章主标题 `23–26px`，桌面端 `736px` 聚焦单栏。
- **四季 × 昼夜 8 景实时背景**：零依赖 `<canvas>` 物理动态引擎，仅在正文栏两侧留白柔和运行，跨页持久化零跳变；按月份自动匹配，也可在页脚或 `⌘K` 随时切换 `春 / 夏 / 秋 / 冬 / 静`：
  - **春**：风絮落瓣（昼） / 夜瓣微影（夜）
  - **夏**：竹影斑驳 · 多簇双层景深（昼） / 静夜微萤（夜）
  - **秋**：疏叶清风 · 银杏与脉叶缓摆（昼） / 秋夜落影（夜）
  - **冬**：素雪轻尘（昼） / 静夜细雪（夜）
- **克制流畅微动效**：
  - 路由悬停预取 + 正文区 `~85ms` 极轻柔切入（零退场停顿、不触碰顶栏 / 页脚 / 背景画布）；
  - 右上角明暗切换水波过渡、顶栏磁吸滑动底托、列表悬停兄弟柔化、右侧目录流体游标、底部阅读进度胶囊、图片 FLIP 原位缩放灯箱、脚注悬浮气泡。
- **完整写作与检索能力**：
  - Markdown / MDX、Expressive Code（单色主题 + 一键复制）、KaTeX 数学公式、自定义 Callout / LinkCard / Tabs / Figure 组件；
  - Pagefind 1.6 静态全文检索（`⌘K` 或 `/` 呼出，开发期自动降级 `/search.json`）；
  - RSS 订阅（`/rss.xml`）、Sitemap、自动生成单色排印 OG 分享图、自托管 **Waline v3** 评论系统（未配置后端前自动以本地预览模式运行）。

---

## 项目结构

```text
.
├── deploy/
│   ├── README.md                  # ★ VPS 首次部署、本地直推、日常增删改、备份与迁移完整手册
│   ├── Caddyfile                  # Caddy 自动 HTTPS + 静态站 + Waline 反代配置
│   ├── deploy.env.example         # 本地直推 VPS 的配置模板（复制为 deploy.env，不入 Git）
│   ├── docker-compose.yml         # 可选：Waline 评论服务（Docker + SQLite）
│   └── .env.example               # 可选：Waline 环境变量模板
├── public/                        # 原样输出的静态资源（favicon、文章配图等）
├── scripts/
│   ├── new.mjs                    # 快速新建文章 / MDX / 随记脚手架
│   └── deploy.mjs                 # ★ 本地一键构建并直推 VPS 脚本（跨平台，无需额外依赖）
├── src/
│   ├── config.ts                  # ★ 站点信息、域名、导航、社交链接与 Waline 配置
│   ├── content.config.ts          # 文章 / 随记 / 作品 Schema 定义
│   ├── content/
│   │   ├── writing/               # ★ 文章目录（.md / .mdx）
│   │   ├── notes/                 # ★ 随记目录（.md）
│   │   └── craft/projects.json    # ★ 作品列表数据
│   ├── components/                # 顶栏、页脚、四季画布、命令面板、目录、评论等组件
│   ├── layouts/                   # Shell 全局布局与 Essay 长文阅读布局
│   ├── pages/                     # 页面路由与 RSS / Sitemap / OG 接口
│   ├── scripts/                   # 四季引擎、动效交互、⌘K 搜索、Waline 挂载
│   └── styles/                    # tokens / base / motion / prose 样式体系
├── astro.config.ts                # Astro、Expressive Code、Markdown/MDX 与预取配置
└── package.json
```

---

## 本地开发与发布命令

> 环境要求：**Node.js >= 22.23.4**（推荐 **Node.js 26 LTS**），本地自带 `ssh` 与 `tar`（Windows 10/11、macOS、Linux 均原生内置）。

```bash
npm install                    # 安装依赖
npm run dev                    # 本地实时开发（http://localhost:4321）
npm run check                  # Astro + TypeScript 静态检查
npm run build                  # 构建静态产物 dist/ + 生成 Pagefind 全文搜索索引
npm run preview                # 本地预览生产构建（可测试 Pagefind 搜索）
npm run deploy                 # ★ 本地检查、构建并一键直推到 VPS（全量同步，自动删旧页）
npm run deploy -- --dry-run    # 试跑检查与构建，不连接 VPS
npm run deploy -- --skip-build # 直接把现有 dist/ 推到 VPS
npm run clean                  # 清理构建与 Astro 内容缓存
npm run new -- "文章标题"       # 新建 Markdown 文章草稿（支持 --mdx / --note）
```

---

## 首次上线前个性化配置

1. **编辑 [src/config.ts](src/config.ts)**：
   - 修改 `SITE.name`、`SITE.title`、`SITE.author`、`SITE.headline`、`SITE.description`；
   - 将 `SITE.url` 改为你的正式域名（例如 `'https://blog.yourdomain.com'`，`astro.config.ts`、RSS、Sitemap、OG 图都会自动使用它）；
   - 修改 `LINKS.github` / `LINKS.email`；
   - `COMMENTS.serverURL`：部署好 Waline 后填评论域名（如 `'https://comments.yourdomain.com'`）；暂不部署时留默认即可，评论区会自动进入单色本地预览态。
2. **编辑 [src/pages/about.astro](src/pages/about.astro)** 与 `public/favicon.svg`。
3. **配置本地直推参数**：复制 `deploy/deploy.env.example` 为 `deploy/deploy.env`，填入你的 VPS IP、SSH 用户名与站点目录（默认 `/var/www/blog`）。`deploy/deploy.env` 已被 `.gitignore` 忽略，不会进入 GitHub。

---

## 日常运维速查（全部本地直接推送 VPS）

| 操作 | 本地执行 | 同步线上 | 备份源码（可选随时） |
| --- | --- | --- | --- |
| **发新文章** | `npm run new -- "标题"`，写完改 `draft: false`（或删掉该行） | `npm run deploy` | `git add . && git commit && git push` |
| **修改文章 / 样式** | 编辑 `.md/.mdx`（可选加 `updatedDate`）或修改 `src/` | `npm run deploy` | `git add . && git commit && git push` |
| **暂时隐藏文章** | 将文章 Frontmatter 设为 `draft: true`（保留源文件） | `npm run deploy` | `git add . && git commit && git push` |
| **彻底删除文章** | 直接删除 `src/content/writing/xxx.md` 及无用图片 | `npm run deploy`（自动清掉 VPS 旧页面与索引） | `git add -A && git commit && git push` |
| **发 / 改 / 删随记** | `npm run new -- --note "短标识"` 或编辑/删除 `src/content/notes/*.md` | `npm run deploy` | `git add -A && git commit && git push` |
| **更新作品集** | 编辑 `src/content/craft/projects.json` | `npm run deploy` | `git add . && git commit && git push` |
| **撤回错误上线** | `git checkout` 或 `git revert HEAD` 恢复本地文件 | `npm run deploy` | `git push` |
| **审核 / 删除评论** | 登录自托管 Waline 后台 `https://comments.yourdomain.com/ui` | 实时生效，无需 `deploy` | VPS 定时备份 SQLite |

---

## 完整 VPS 部署与迁移手册

关于 **VPS 初始化、Caddy 自动 HTTPS、SSH 免密、一键本地直推细节、Waline 评论部署、文章增删改与回滚、SQLite 备份恢复、换新 VPS 零停机迁移、换域名、换电脑继续维护以及故障排查**，请完整查看：

👉 **[deploy/README.md — VPS 部署、本地直推与迁移完全指南](deploy/README.md)**
