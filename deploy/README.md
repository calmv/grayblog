# VPS 部署、本地直推与迁移完全指南

本指南围绕 **「本地写作与构建 → SSH 一键直推 VPS」** 的极简工作流编写。GitHub（`grayblog`）仅用于托管源码与版本历史，**整个发布、修改、删除与回滚链路完全不依赖 GitHub Actions，不经过任何第三方中转**。

---

## 目录

1. [整体架构与上线前准备](#1-整体架构与上线前准备)
2. [VPS 首次初始化（Caddy + 防火墙 + SSH 免密）](#2-vps-首次初始化caddy--防火墙--ssh-免密)
3. [本地配置与一键直推上线（`npm run deploy`）](#3-本地配置与一键直推上线npm-run-deploy)
4. [部署 Waline 评论服务（可选，Docker + SQLite）](#4-部署-waline-评论服务可选docker--sqlite)
5. [日常操作手册：发送 / 修改 / 删除 / 隐藏 / 回滚 / 评论管理](#5-日常操作手册发送--修改--删除--隐藏--回滚--评论管理)
6. [系统与组件更新](#6-系统与组件更新)
7. [数据备份与恢复](#7-数据备份与恢复)
8. [整站迁移（换新 VPS / 换域名 / 换电脑维护）](#8-整站迁移换新-vps--换域名--换电脑维护)
9. [常见问题排查（FAQ）](#9-常见问题排查faq)

---

## 1. 整体架构与上线前准备

```text
你的本地电脑 (Windows / macOS / Linux)
   ├── 写作与预览: npm run dev
   ├── 一键直推上线: npm run deploy
   │     └── 本地 check + build (含 Pagefind 全文索引)
   │         └── 通过内置 tar + ssh 流式上传到 VPS 临时目录 -> 校验权限 -> 全量原子同步到 /var/www/blog
   └── 源码备份 (随时可选): git push origin main ──▶ GitHub (grayblog)

VPS (Ubuntu 22.04/24.04 或 Debian 12)
   ├── Caddy (80/443，自动申请并续期 HTTPS 证书，内存仅 ~20MB)
   │     ├── https://blog.example.com      ──▶ 静态目录 /var/www/blog
   │     └── https://comments.example.com  ──▶ 反代本机 127.0.0.1:8360
   └── Docker (可选): Waline v3 + SQLite (/srv/blog-deploy/data/waline.sqlite)
```

> **这套直推方案的核心优势**：
> - **跨平台零额外工具**：`npm run deploy` 仅调用系统自带的 `tar` 和 `ssh`（Windows 10/11 PowerShell、macOS、Linux 均开箱即用，Windows 无需折腾安装 `rsync`）；
> - **秒级直达，不绕弯路**：本地构建 2 秒 + 压缩上传 1–3 秒，改完立刻看到线上效果；
> - **防中途断网破站**：先完整解压到 VPS `/tmp/grayblog-release.XXXXXX` 并自动统一权限（`755` / `a+rX`，杜绝 Caddy 403），最后再全量同步覆盖 `/var/www/blog`，并自动清除已删除文章的旧文件；
> - **VPS 零构建负担**：服务器上不需要安装 Node.js，最小配置小鸡也能飞快运行。

### 1.1 DNS 域名解析

在域名服务商处添加解析记录（下文所有 `example.com` 请替换为你自己的域名）：

| 类型 | 主机记录 | 记录值 | 说明 |
| --- | --- | --- | --- |
| `A` | `blog`（或 `@` 用根域名） | 你的 VPS 公网 IP | 博客主站 |
| `A` | `comments` | 你的 VPS 公网 IP | Waline 评论服务（暂不启用评论可先不加） |

> 若使用 Cloudflare，**首次申请 HTTPS 证书前请先关闭橙云代理（改为仅 DNS / 灰云）**，等 Caddy 签发证书成功后再按需开启橙云，并将 Cloudflare SSL/TLS 模式设为 `Full (strict)`。

### 1.2 上线前修改站点配置

编辑本地 [src/config.ts](../src/config.ts)：

- `SITE.url`：填你的正式域名（如 `'https://blog.example.com'`，`astro.config.ts`、RSS、Sitemap、OG 图会自动复用）；
- `SITE.name`、`SITE.title`、`SITE.author`、`SITE.headline`、`SITE.description`、`LINKS` 按需改为自己的信息；
- `COMMENTS.serverURL`：如果先部署博客本体、稍后再上评论，先留默认不动即可（评论区会以单色预览态正常展示）；装好 Waline 后再改成 `'https://comments.example.com'`。

---

## 2. VPS 首次初始化（Caddy + 防火墙 + SSH 免密）

以下以 **Ubuntu 22.04 / 24.04 或 Debian 12** 为例。

### 2.1 安装基础工具与 Caddy

登录 VPS 后执行：

```bash
sudo apt update
sudo apt install -y curl rsync sqlite3 debian-keyring debian-archive-keyring apt-transport-https

# 安装官方源 Caddy（自动申请并续期 HTTPS 证书）
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
  | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
  | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update
sudo apt install -y caddy
```

### 2.2 配置防火墙（UFW）

仅开放 SSH（默认 `22`，如修改过 SSH 端口请对应放行）、HTTP（`80`）和 HTTPS（`443`）：

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80,443/tcp
sudo ufw enable
sudo ufw status
```

### 2.3 创建静态站点目录

```bash
sudo mkdir -p /var/www/blog
# 把写权限赋予你后续用来 SSH 推送的用户（若直接用 root 登录可省略 chown）
sudo chown -R "$USER":"$USER" /var/www/blog
```

### 2.4 写入并启用 Caddyfile

打开 `/etc/caddy/Caddyfile`：

```bash
sudo nano /etc/caddy/Caddyfile
```

把本仓库 [deploy/Caddyfile](./Caddyfile) 的内容复制进去，修改其中的邮箱和域名（如果**暂不部署 Waline 评论**，先删掉或注释掉末尾 `comments.example.com { ... }` 那段）。

校验语法并重载 Caddy：

```bash
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl enable --now caddy
sudo systemctl reload caddy
```

### 2.5 配置本地到 VPS 的 SSH 免密登录（强烈建议）

不配免密也能用（每次 `npm run deploy` 手动输一次密码），配好免密后每次发文章真正做到**一条命令无交互秒推**。

在**本地电脑**执行：

```bash
# 如果本机还没有 ~/.ssh/id_ed25519，先生成一把（已存在可跳过此步）
ssh-keygen -t ed25519 -C "my-blog-vps"
```

把本地公钥追加到 VPS：

- **Windows PowerShell**：
  ```powershell
  Get-Content "$env:USERPROFILE\.ssh\id_ed25519.pub" | ssh 你的用户名@你的VPS_IP "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys"
  ```
- **macOS / Linux / Git Bash**：
  ```bash
  ssh-copy-id 你的用户名@你的VPS_IP
  ```

测试免密登录：

```bash
ssh 你的用户名@你的VPS_IP "ls -ld /var/www/blog"
```

---

## 3. 本地配置与一键直推上线（`npm run deploy`）

### 3.1 填写本地部署配置

在本地项目根目录，复制模板文件：

- **Windows PowerShell**：
  ```powershell
  Copy-Item deploy\deploy.env.example deploy\deploy.env
  ```
- **macOS / Linux**：
  ```bash
  cp deploy/deploy.env.example deploy/deploy.env
  ```

编辑 `deploy/deploy.env`（此文件已被 `.gitignore` 忽略，**绝不会被提交到 GitHub**）：

```dotenv
VPS_HOST=1.2.3.4             # 改成你的 VPS 公网 IP 或域名
VPS_USER=root                # 改成你的 SSH 用户名（如 ubuntu / deploy / root）
VPS_PORT=22                  # SSH 端口（默认 22）
VPS_PATH=/var/www/blog       # 与 Caddyfile 中 root 一致
SSH_KEY=                     # 留空自动用 ~/.ssh/id_ed25519；若用自定义私钥可填路径
```

### 3.2 试跑校验并首次上线

```bash
# 先试跑一次（本地检查 + 构建 + 统计产物，不连接 VPS）
npm run deploy -- --dry-run

# 确认无误后正式直推上线
npm run deploy
```

看到 `部署完成！线上站点与全文搜索索引已同步更新。` 后，直接打开 `https://blog.example.com` 即可看到完整线上博客！

> **常用快捷参数**：
> - `npm run deploy`：完整流程（`check` → `build` → 同步到 VPS）
> - `npm run deploy -- --skip-check`：跳过类型检查，只构建并推送（紧急改错字更快）
> - `npm run deploy -- --skip-build`：直接推送本地已构建好的 `dist/`

### 3.3 纯手工推送备选命令（不走脚本时）

如果你想了解底层或临时手工推一次：

- **macOS / Linux / WSL / Git Bash**（已装 `rsync`）：
  ```bash
  npm run build
  rsync -az --delete dist/ 你的用户名@你的VPS_IP:/var/www/blog/
  ```
- **Windows PowerShell**（仅用原生 `scp`，注意先清空远程旧文件以防残留）：
  ```powershell
  npm run build
  ssh 你的用户名@你的VPS_IP "rm -rf /var/www/blog/*"
  scp -r dist/* 你的用户名@你的VPS_IP:/var/www/blog/
  ```

---

## 4. 部署 Waline 评论服务（可选，Docker + SQLite）

如果不部署 Waline，评论区会自动以本地预览模式显示，不影响博客正常运行。需要真实评论系统时，按以下步骤在 VPS 启用：

### 4.1 在 VPS 安装 Docker

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
# 退出 SSH 重新登录一次使 docker 用户组生效
```

### 4.2 上传配置并启动 Waline

在 VPS 创建部署目录：

```bash
sudo mkdir -p /srv/blog-deploy
sudo chown -R "$USER":"$USER" /srv/blog-deploy
```

从本地把 `deploy/docker-compose.yml` 和 `deploy/.env.example` 传到 VPS：

```bash
scp deploy/docker-compose.yml deploy/.env.example 你的用户名@你的VPS_IP:/srv/blog-deploy/
```

在 VPS 上配置 `.env` 并启动容器：

```bash
cd /srv/blog-deploy
cp .env.example .env
openssl rand -hex 32   # 复制生成的随机串，填入 .env 的 JWT_TOKEN
nano .env
```

`.env` 核心配置项：

| 变量 | 说明 |
| --- | --- |
| `JWT_TOKEN` | 必填，随机 64 位字符串 |
| `SITE_NAME` | 博客名称（如 `且见`） |
| `SITE_URL` | 博客完整 URL（如 `https://blog.example.com`） |
| `SECURE_DOMAINS` | 允许调用评论接口的域名，**不要带 `https://`**，多个用英文逗号隔开；**务必同时包含博客域名与评论域名**（如 `blog.example.com,comments.example.com`），否则访问 `/ui/register` 会报 `403 Forbidden` |
| `SQLITE_PATH` | 保持 `/app/data`（实际落在 VPS `/srv/blog-deploy/data/waline.sqlite`） |
| `COMMENT_AUDIT` | 建议设为 `true`（新评论需管理员审核后显示，防垃圾刷屏） |
| `SMTP_*` | 选填，新评论邮件提醒 |
| `TURNSTILE_*` / `AKISMET_KEY` | 选填，人机验证与反垃圾 |

启动前先下载 Waline 官方初始 SQLite 数据库模板（Waline 不会自动建表，缺少该文件会在注册时报错 `no such table: wl_Users`），然后启动服务并确认 `/etc/caddy/Caddyfile` 已取消注释 `comments.example.com` 区块：

```bash
mkdir -p /srv/blog-deploy/data
curl -fsSL https://raw.githubusercontent.com/walinejs/waline/main/assets/waline.sqlite -o /srv/blog-deploy/data/waline.sqlite
chmod 664 /srv/blog-deploy/data/waline.sqlite

docker compose up -d
docker compose logs -f waline
# 看到 Workers: 1 后按 Ctrl+C 退出日志查看，然后重载 Caddy
sudo systemctl reload caddy
```

### 4.3 抢注管理员并接入博客

1. **立刻**访问 `https://comments.example.com/ui/register` 注册你的管理员账号（**第一个注册的用户自动为管理员**）；
2. 修改本地 [src/config.ts](../src/config.ts) 中的 `COMMENTS.serverURL` 为 `'https://comments.example.com'`；
3. 在本地运行一次 `npm run deploy`，文章底部评论区立即切为真实后端。

---

## 5. 日常操作手册：发送 / 修改 / 删除 / 隐藏 / 回滚 / 评论管理

所有日常内容操作都在**本地完成 → `npm run deploy` 几秒同步上线**；想存一份源码快照时再顺手 `git commit && git push` 到 GitHub `grayblog` 即可（两者互不依赖）。

### 5.1 发送（发布）新文章

1. 快速创建草稿：
   ```bash
   # 普通 Markdown 文章
   npm run new -- "文章标题"

   # 需要使用 Callout / Tabs / Figure 等交互组件的 MDX 文章
   npm run new -- --mdx "交互式教程标题"
   ```
   文件生成在 `src/content/writing/<slug>.md`（推荐把文件名改成简短英文或拼音，例如 `vps-notes.md`，网址即 `/writing/vps-notes/`）。

2. 编辑文章 Frontmatter 与正文（完整字段说明）：
   ```yaml
   ---
   title: 文章标题
   description: 一句话摘要（用于列表简介、SEO 与 OG 分享图）
   publishDate: 2026-12-18
   updatedDate: 2026-12-20      # 可选：后续修订日期
   category: 技术               # 分类（默认：随笔）
   tags:
     - Astro
     - VPS
   series: 造一座安静的博客      # 可选：专栏名（自动聚合到专栏页）
   seriesOrder: 1               # 可选：专栏排序
   pinned: false                # 可选：true 会在列表置顶并带「置顶」角标
   featured: false              # 可选：精选标记
   draft: false                 # ★ 草稿开关：true 仅本地可见，false 才发布上线
   math: false                  # 可选：含 KaTeX 数学公式时设为 true
   outdatedWarning: true        # 可选：超过 365 天显示时效提示
   cover: /images/demo.webp     # 可选：封面图（放在 public/images/ 下）
   coverAlt: 封面图描述
   ---
   ```

3. **文章配图**：放到 `public/images/文章目录/pic.webp`，在正文用 `![说明](/images/文章目录/pic.webp)` 引用（点击自动支持 FLIP 缩放灯箱）。

4. 本地预览确认排版与明暗效果：
   ```bash
   npm run dev
   ```

5. 把 `draft: true` 改为 `draft: false`（或删除该行），一键推送到 VPS：
   ```bash
   npm run deploy
   ```
   可选顺手同步源码到 GitHub：
   ```bash
   git add . && git commit -m "post: 发布《文章标题》" && git push
   ```

### 5.2 修改文章 / 页面样式 / 站点配置

1. 直接编辑 `src/content/writing/*.md`（较大修改建议顺便更新 `updatedDate: YYYY-MM-DD`，文章页会自动显示「修订于 ...」）或修改 `src/` 代码；
2. 本地 `npm run dev` 检查无误；
3. 执行：
   ```bash
   npm run deploy
   ```
   页面 HTML、CSS/JS 哈希资源、RSS、OG 图与 Pagefind 搜索索引都会一次性全量更新到 VPS。

### 5.3 暂时隐藏文章（撤回为草稿）

如果文章暂时不想公开，但本地还要保留源文件继续改：

1. 在该文章的 Frontmatter 中加上 `draft: true`；
2. 执行 `npm run deploy`；
3. 线上文章详情页、列表、标签、专栏、RSS 与 `⌘K` 全文搜索中会自动移除它；本地 `npm run dev` 仍可继续查看与编辑。

### 5.4 彻底删除文章（与配图）

1. 在本地直接删除 `src/content/writing/要删的文章.md`（以及 `public/images/` 下对应的无用图片）；
2. 执行 `npm run deploy`；
3. 部署脚本在 VPS 上使用 `--delete` 全量镜像同步，**会自动删掉 VPS `/var/www/blog` 里对应的旧 HTML 目录、旧 OG 图和旧搜索分片**，绝不留死链或残留文件；
4. 若该文章之前有读者留言，想同步清理评论，请登录 Waline 后台删掉对应路径的评论。

### 5.5 发送 / 修改 / 删除「随记」与「作品」

- **随记**：
  - 新建：`npm run new -- --note "短标识"`（生成在 `src/content/notes/YYYY-MM-DD-短标识.md`，支持 `tags` 与 `draft: true`）；
  - 修改 / 删除：直接编辑或删除对应 `.md` 文件 → `npm run deploy`。
- **作品**：
  - 直接增删改 [src/content/craft/projects.json](../src/content/craft/projects.json) 中的 JSON 条目 → `npm run deploy`。

### 5.6 改坏了如何快速回滚

因为你用 Git 管理本地源码，如果刚推上 VPS 的改动有问题：

```bash
# 查看最近几次提交记录
git log -n 5 --oneline

# 方式一：安全回滚最近一次提交（保留历史）
git revert HEAD
npm run deploy

# 方式二：还没提交就被改乱了，直接还原工作区文件
git checkout -- src/
npm run deploy
```

### 5.7 管理、审核与删除评论（Waline 后台）

1. 打开 `https://comments.example.com/ui` 登录管理员账号；
2. 可实时执行：**审核通过 / 标记垃圾 / 编辑内容 / 置顶 / 彻底删除 / 封禁 IP**；
3. 评论管理实时生效，不需要重新运行 `npm run deploy`。

---

## 6. 系统与组件更新

### 6.1 更新本地项目依赖

```bash
npm outdated
npm update
npm run clean
npm run deploy
```

### 6.2 更新 VPS 上的 Waline 镜像

```bash
cd /srv/blog-deploy
# 升级前先热备份一份 SQLite 数据库
sqlite3 ./data/waline.sqlite ".backup './data/waline-pre-upgrade.sqlite'"
docker compose pull
docker compose up -d
docker image prune -f
```

### 6.3 更新 VPS 系统与 Caddy

```bash
sudo apt update && sudo apt upgrade -y
sudo systemctl status caddy
```

---

## 7. 数据备份与恢复

整座博客真正需要保护的资产只有 **3 份**：

| 数据 | 位置 | 备份方式 |
| --- | --- | --- |
| **文章、随记、作品与源码** | 本地电脑 + GitHub `grayblog` 仓库 | 日常 `git push` 即完成异地版本备份 |
| **Waline 评论数据库** | VPS `/srv/blog-deploy/data/waline.sqlite` | **核心动态数据，务必配置定时热备 + 定期拉回本地** |
| **私有配置** | 本地 `deploy/deploy.env`、VPS `/srv/blog-deploy/.env`、`/etc/caddy/Caddyfile` | 本地离线妥善保管（绝不推上公开仓库） |

### 7.1 VPS 配置 SQLite 每日自动热备份

```bash
mkdir -p /srv/backups
crontab -e
```

末尾加入两行（每天凌晨 03:00 热备份，并自动清理 30 天前旧备份）：

```cron
0 3 * * * sqlite3 /srv/blog-deploy/data/waline.sqlite ".backup '/srv/backups/waline-$(date +\%F).sqlite'"
15 3 * * * find /srv/backups -name "waline-*.sqlite" -mtime +30 -delete
```

在本地电脑随时可一键拉一份异地备份留底：

```bash
mkdir -p ./vps-backups
scp 你的用户名@你的VPS_IP:/srv/backups/waline-*.sqlite ./vps-backups/
```

### 7.2 从备份恢复评论数据库

```bash
cd /srv/blog-deploy
docker compose down
cp /srv/backups/waline-2026-12-18.sqlite ./data/waline.sqlite
docker compose up -d
```

---

## 8. 整站迁移（换新 VPS / 换域名 / 换电脑维护）

### 8.1 迁移到新 VPS（零停机平滑切换）

建议迁移前 24 小时先把域名 DNS 的 TTL 调低（如 `60–300` 秒）：

1. **备份旧 VPS 的 Waline 与 Caddy 配置**（如未部署 Waline，可跳过备份 SQLite，直接看第 2 步）：
   ```bash
   # 在旧 VPS 执行
   sqlite3 /srv/blog-deploy/data/waline.sqlite ".backup '/tmp/waline-migrate.sqlite'"
   tar -czf /tmp/blog-vps-migrate.tar.gz \
     /tmp/waline-migrate.sqlite \
     /srv/blog-deploy/.env \
     /srv/blog-deploy/docker-compose.yml \
     /etc/caddy/Caddyfile
   ```
   将 `/tmp/blog-vps-migrate.tar.gz` 下载到本地电脑。

2. **初始化新 VPS**：
   按本文 [第 2 节](#2-vps-首次初始化caddy--防火墙--ssh-免密) 在新 VPS 装好 Caddy、rsync、sqlite3、UFW、创建 `/var/www/blog` 并配好 SSH 免密登录。

3. **在新 VPS 恢复 Waline 与 Caddyfile**（若启用了评论）：
   ```bash
   # 先安装 Docker（见第 4.1 节），上传迁移包后在新 VPS 解压恢复：
   mkdir -p /tmp/migrate-unpack /srv/blog-deploy/data
   tar -xzf blog-vps-migrate.tar.gz -C /tmp/migrate-unpack
   cp /tmp/migrate-unpack/srv/blog-deploy/.env /srv/blog-deploy/
   cp /tmp/migrate-unpack/srv/blog-deploy/docker-compose.yml /srv/blog-deploy/
   cp /tmp/migrate-unpack/tmp/waline-migrate.sqlite /srv/blog-deploy/data/waline.sqlite
   sudo cp /tmp/migrate-unpack/etc/caddy/Caddyfile /etc/caddy/Caddyfile

   cd /srv/blog-deploy && docker compose up -d
   curl -I http://127.0.0.1:8360
   ```

4. **从本地把最新博客直推到新 VPS**：
   修改本地 `deploy/deploy.env` 里的 `VPS_HOST`（改为新 VPS IP），直接运行：
   ```bash
   npm run deploy
   ```
   一瞬间新 VPS 的 `/var/www/blog` 就已完整就绪。

5. **切换 DNS**：
   在域名服务商处将 `blog`（和 `comments`）的 A 记录改为新 VPS IP，并在新 VPS 重载 Caddy：
   ```bash
   sudo systemctl reload caddy
   ```
   待新 VPS 自动签发好 HTTPS 证书、确认文章与历史评论全部正常后，再释放旧 VPS。

### 8.2 更换域名迁移

1. 修改本地 [src/config.ts](../src/config.ts) 的 `SITE.url` 与 `COMMENTS.serverURL`；
2. 若启用了 Waline，修改 VPS `/srv/blog-deploy/.env` 中的 `SITE_URL` 和 `SECURE_DOMAINS`（不带协议），执行 `docker compose up -d`；
3. 修改 VPS `/etc/caddy/Caddyfile` 里的主站与评论域名；若想保留旧域名 SEO 权重，可在 Caddyfile 增加 301 重定向：
   ```caddyfile
   old-blog.example.com {
       redir https://new-blog.example.com{uri} permanent
   }
   ```
4. 在 VPS 执行 `sudo systemctl reload caddy`，在本地执行 `npm run deploy` 即完成切换。

### 8.3 换一台电脑继续写作与部署

1. 在新电脑安装 Node.js 26 LTS 与 Git；
2. 从 GitHub 克隆源码并安装依赖：
   ```bash
   git clone https://github.com/calmv/grayblog.git
   cd grayblog
   npm install
   ```
3. 配好新电脑到 VPS 的 SSH 免密，复制 `deploy/deploy.env.example` 为 `deploy/deploy.env` 并填回你的 VPS 信息；
4. 运行 `npm run deploy` 即可无缝继续维护！

---

## 9. 常见问题排查（FAQ）

1. **`npm run deploy` 提示找不到 `deploy/deploy.env` 或 `VPS_HOST=1.2.3.4`？**
   - 先复制 `deploy/deploy.env.example` 为 `deploy/deploy.env`，并把里面的 IP、用户名改成你的真实 VPS 信息。
2. **推送报 `Permission denied`（SSH 认证失败或无法写入 `/var/www/blog`）？**
   - 先单独执行 `ssh 你的用户名@你的VPS_IP "touch /var/www/blog/.test && rm /var/www/blog/.test"` 定位是 SSH 登录问题还是目录权限问题；
   - 若目录权限不足，在 VPS 执行 `sudo chown -R "$USER":"$USER" /var/www/blog`。
3. **打开网站报 `403 Forbidden` 或 HTTPS 证书签发失败？**
   - `npm run deploy` 已自动设置目录 `755`、文件 `a+rX`；若之前手工用 `scp` 传过文件，可在 VPS 执行 `sudo chmod -R a+rX /var/www/blog` 修复；
   - HTTPS 证书签发失败请检查：① 域名 A 记录是否已解析到该 VPS；② 云厂商安全组与 UFW 是否放行了 `80/443`；③ Cloudflare 首次签发前是否已关闭橙云代理。
4. **评论区依然显示“本地预览模式”或提交评论跨域报错？**
   - 检查 [src/config.ts](../src/config.ts) 的 `COMMENTS.serverURL` 是否已改为真实 `https://` 评论域名（含 `example.com` 会自动进入预览模式）；
   - 检查 VPS `/srv/blog-deploy/.env` 的 `SECURE_DOMAINS` 是否与博客主站域名一致且**不含 `https://`**，改完后运行 `docker compose up -d`。
5. **改完文章推上去，浏览器打开还是旧页面？**
   - 确认 Caddyfile 保留了 HTML 的 `Cache-Control "public, max-age=0, must-revalidate"`，并强刷一次浏览器（`Ctrl + F5`）。
6. **本地构建出现 Astro 内容缓存异常？**
   - 执行 `npm run clean && npm run deploy`。
7. **上线安全检查清单**：
   - [ ] Waline 仅监听 `127.0.0.1:8360`，未暴露公网端口
   - [ ] VPS SSH 禁用密码登录、仅使用密钥认证
   - [ ] UFW 仅开放 SSH / 80 / 443
   - [ ] `deploy/deploy.env`、`deploy/.env`、`deploy/data/` 不提交进 Git
   - [ ] 已开启 SQLite 每日自动热备份，并定期拉回本地一份
