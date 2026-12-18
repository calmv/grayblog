---
title: 自托管 Waline，让评论回归简单
description: 用 Docker 部署 Waline，让任何有邮箱的读者都能留言，同时守住反垃圾的底线。
publishDate: 2026-11-15
category: 技术
series: 造一座安静的博客
seriesOrder: 2
tags:
  - Waline
  - 技术
  - 部署
---

## 为什么不用 Giscus

Giscus 很省心，评论直接存进 GitHub Discussions。但它有一个硬门槛：**留言必须有 GitHub 账号**。

对于一个写生活和技术笔记的博客来说，这个门槛太高了。我想要的只是「填个昵称、留个邮箱、说句话」。于是换成了可以自托管的 Waline。

## 部署

Waline 是一个 Node 服务，可以用 Docker 一条命令跑起来，数据库直接用 SQLite：

```yaml title="deploy/docker-compose.yml"
services:
  waline:
    image: lizheming/waline:latest
    container_name: waline
    restart: unless-stopped
    ports:
      - "127.0.0.1:8360:8360"
    volumes:
      - ./data:/app/data
    env_file:
      - .env
```

再在 Caddy 里把 `comments.example.com` 反代到 `127.0.0.1:8360`，HTTPS 会自动配置好。

:::warning[首次部署务必立刻注册管理员]
部署完成后请立即访问 `/ui/register` 注册管理员账号，第一个注册的用户就是管理员。
:::

邮箱只用于两件事：显示 Gravatar 头像、在有人回复时发送通知。它不会公开显示，也不要求验证。

## 反垃圾策略

开放评论必然会有机器人来试。我的组合是：

1. 新评论先审核，通过一次后自动放行
2. Cloudflare Turnstile 人机验证
3. Akismet 过滤（个人博客免费）
4. 评论频率限制与关键词过滤

对低流量的个人博客来说，这套配置已经足够。

## 小结

评论系统的价值在于「让人愿意说话」。降低门槛，同时把垃圾挡在外面，剩下的交给时间。
