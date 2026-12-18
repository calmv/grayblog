---
title: 用 Astro 搭建一个轻快的博客
description: 这个博客的技术选型，以及页面过渡、搜索和样式上的几个关键实现。
publishDate: 2026-11-18
updatedDate: 2026-12-16
category: 技术
series: 造一座安静的博客
seriesOrder: 1
tags:
  - Astro
  - 技术
  - 架构
featured: true
---

## 为什么是 Astro

个人博客的内容基本是静态的，没有必要为每一页都加载一整套前端框架。Astro 默认输出纯 HTML，只有需要交互的地方才加载 JavaScript，这让首屏非常轻。

一个最简单的 Astro 页面大概是这样：

```astro title="src/pages/index.astro"
---
import { getCollection } from 'astro:content';

const title = '你好，Astro';
const posts = await getCollection('blog');
---

<main>
  <h1>{title}</h1>
  <p>共 {posts.length} 篇文章</p>
</main>
```

没有 `useEffect`，没有客户端路由，构建出来的就是一个 HTML 文件。

## 页面过渡

站点用 Astro 的 `ClientRouter` 配合浏览器的 View Transitions API。切页时顶栏留在原位，新的正文以柔和的物理缓动曲线淡入并轻盈上浮，主题切换则从点击坐标泛起水波扩散。

```css title="src/styles/global.css" {3-5}
@media (prefers-reduced-motion: no-preference) {
  main {
    view-transition-name: page-canvas;
  }

  ::view-transition-new(page-canvas) {
    animation: silk-page-in 420ms cubic-bezier(0.22, 1, 0.36, 1) both;
  }
}
```

:::tip[关于无障碍与动效克制]
开启系统的「减弱动态效果（`prefers-reduced-motion: reduce`）」后，翻页、主题切换、元素入场和菜单开合都会自动降级为瞬时完成。
:::

## 搜索与性能

搜索使用 Pagefind：构建时扫描文章正文，生成静态分片索引；浏览器端按需加载，不需要任何后端服务。开发期则自动回退到轻量 JSON 索引，保证本地调试同样顺畅。

| 项目 | 做法 |
| --- | --- |
| 页面 | 构建期静态生成（SSG） |
| 搜索 | Pagefind 静态索引 + 开发期 JSON 降级 |
| 图片 | 原生懒加载 + 丝滑缩放灯箱 |
| 动效 | GPU 合成 CSS + View Transitions API |
| 评论 | 滚动接近评论区再懒加载 |

## 写在最后

技术选型没有标准答案。对个人博客来说，能长期维护、写起来顺手，比任何 benchmark 都重要。

这里用到的所有代码和配置都在仓库里，欢迎参考。
