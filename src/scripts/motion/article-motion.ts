import { showToast } from './reveal';

const RING_CIRCUMFERENCE = 62.83; // 2 * π * 10

/**
 * 长文阅读交互引擎 (<essay-motion>)
 * - 右侧极简目录「流体竖线游标」平滑插值滑动
 * - 底部「灵动阅读胶囊」自动显隐、环形进度与紧凑目录抽屉
 * - 标题锚点复制（带图标形态反馈与轻提示）
 */
class EssayMotion extends HTMLElement {
  private controller?: AbortController;
  private frame = 0;

  connectedCallback() {
    if (this.controller) return;
    const article = this.querySelector<HTMLElement>('[data-essay-article]');
    const body = this.querySelector<HTMLElement>('[data-essay-body]');
    if (!article || !body) return;

    this.controller = new AbortController();
    const { signal } = this.controller;

    const tocCursor = this.querySelector<HTMLElement>('[data-toc-cursor]');
    const tocList = this.querySelector<HTMLElement>('[data-toc-list]');
    const pill = this.querySelector<HTMLElement>('[data-reading-pill]');
    const pillToggle = this.querySelector<HTMLButtonElement>('[data-pill-toggle]');
    const pillDrawer = this.querySelector<HTMLElement>('[data-pill-drawer]');
    const pillLabel = this.querySelector<HTMLElement>('[data-pill-label]');
    const pillPercent = this.querySelector<HTMLElement>('[data-pill-percent]');
    const pillRing = this.querySelector<SVGCircleElement>('[data-pill-ring]');
    const pillTop = this.querySelector<HTMLButtonElement>('[data-pill-top]');

    const tocLinks = [...this.querySelectorAll<HTMLAnchorElement>('[data-toc-link]')];
    const tocMap = new Map<string, HTMLAnchorElement[]>();
    for (const link of tocLinks) {
      const id = link.dataset.tocLink!;
      const list = tocMap.get(id) ?? [];
      list.push(link);
      tocMap.set(id, list);
    }

    const headings = [...body.querySelectorAll<HTMLElement>('[id]')].filter(({ id }) => tocMap.has(id));
    let activeId: string | undefined;

    const moveTocCursor = (id: string | undefined) => {
      if (!tocCursor || !tocList || !id) return;
      const desktopLink = tocList.querySelector<HTMLAnchorElement>(`[data-toc-link="${CSS.escape(id)}"]`);
      if (!desktopLink) return;
      tocCursor.style.opacity = '1';
      tocCursor.style.height = `${desktopLink.offsetHeight - 8}px`;
      tocCursor.style.transform = `translate3d(0, ${desktopLink.offsetTop + 4}px, 0)`;
    };

    const setDrawerOpen = (open: boolean) => {
      if (!pillDrawer || !pillToggle) return;
      pillDrawer.hidden = !open;
      pillToggle.setAttribute('aria-expanded', String(open));
      pill?.classList.toggle('is-open', open);
    };

    pillToggle?.addEventListener(
      'click',
      () => setDrawerOpen(Boolean(pillDrawer?.hidden)),
      { signal },
    );

    pillDrawer?.addEventListener(
      'click',
      (e) => {
        if ((e.target as Element).closest('a')) setDrawerOpen(false);
      },
      { signal },
    );

    document.addEventListener(
      'click',
      (e) => {
        if (!pill || pillDrawer?.hidden) return;
        if (!pill.contains(e.target as Node)) setDrawerOpen(false);
      },
      { signal },
    );

    pillTop?.addEventListener(
      'click',
      () => {
        setDrawerOpen(false);
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
      },
      { signal },
    );

    // 标题锚点复制
    body.addEventListener(
      'click',
      async (event) => {
        const anchor = (event.target as Element | null)?.closest<HTMLAnchorElement>('[data-heading-anchor]');
        if (!anchor) return;
        const id = anchor.dataset.headingAnchor;
        if (!id) return;
        const url = new URL(window.location.href);
        url.hash = encodeURIComponent(id);
        try {
          await navigator.clipboard.writeText(url.href);
          showToast('已复制本节链接');
        } catch {}
      },
      { signal },
    );

    // 复制文章链接按钮（带图标形态变化 Copy <-> Check）
    this.querySelectorAll<HTMLButtonElement>('[data-copy-url]').forEach((btn) => {
      let timer: number | undefined;
      btn.addEventListener(
        'click',
        async () => {
          const url = btn.dataset.copyUrl || window.location.href;
          try {
            await navigator.clipboard.writeText(url);
            btn.setAttribute('data-copied', 'true');
            showToast('已复制文章链接');
            window.clearTimeout(timer);
            timer = window.setTimeout(() => btn.removeAttribute('data-copied'), 1800);
          } catch {
            showToast('复制失败');
          }
        },
        { signal },
      );
      signal.addEventListener('abort', () => window.clearTimeout(timer), { once: true });
    });

    const update = () => {
      this.frame = 0;
      const rect = article.getBoundingClientRect();
      const headerOffset = 84;
      const total = Math.max(1, rect.height - window.innerHeight + headerOffset);
      const progress = Math.max(0, Math.min(1, (headerOffset - rect.top) / total));
      const pct = Math.round(progress * 100);

      if (pill) {
        const showPill = window.scrollY > 220;
        pill.classList.toggle('is-visible', showPill);
        if (!showPill && !pillDrawer?.hidden) setDrawerOpen(false);
      }
      if (pillPercent) pillPercent.textContent = `${pct}%`;
      if (pillRing) {
        pillRing.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - progress));
      }

      if (!headings.length) return;
      let current: string | undefined = headings[0]?.id;
      for (const h of headings) {
        if (h.getBoundingClientRect().top > headerOffset + 32) break;
        current = h.id;
      }
      if (rect.bottom <= window.innerHeight && window.scrollY > 0) {
        current = headings.at(-1)?.id;
      }

      if (current === activeId) return;
      if (activeId) tocMap.get(activeId)?.forEach((link) => link.removeAttribute('aria-current'));
      if (current) {
        const matches = tocMap.get(current);
        matches?.forEach((link) => link.setAttribute('aria-current', 'location'));
        if (pillLabel && matches?.[0]) {
          pillLabel.textContent = matches[0].textContent?.trim() || '目录';
        }
        moveTocCursor(current);
      }
      activeId = current;
    };

    const schedule = () => {
      if (!this.frame) this.frame = requestAnimationFrame(update);
    };

    window.addEventListener('scroll', schedule, { passive: true, signal });
    window.addEventListener('resize', () => {
      schedule();
      moveTocCursor(activeId);
    }, { passive: true, signal });

    const ro = new ResizeObserver(schedule);
    ro.observe(article);
    signal.addEventListener('abort', () => ro.disconnect(), { once: true });
    schedule();
  }

  disconnectedCallback() {
    this.controller?.abort();
    this.controller = undefined;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }
}

if (!customElements.get('essay-motion')) {
  customElements.define('essay-motion', EssayMotion);
}
