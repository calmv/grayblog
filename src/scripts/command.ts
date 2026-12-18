import { showToast } from './motion/reveal';
import type { SeasonMode } from './motion/seasons';

interface PagefindResult {
  url: string;
  excerpt: string;
  meta?: { title?: string };
}

interface PagefindApi {
  init?: () => Promise<void>;
  options?: (opts: { excerptLength: number }) => Promise<void> | void;
  search: (query: string) => Promise<{
    results: Array<{ data: () => Promise<PagefindResult> }>;
  }>;
}

interface IndexEntry {
  url: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  date: string;
}

let pfPromise: Promise<PagefindApi | null> | undefined;
let jsonPromise: Promise<IndexEntry[]> | undefined;

function getPagefind(): Promise<PagefindApi | null> {
  const url = '/pagefind/pagefind.js';
  pfPromise ??= import(/* @vite-ignore */ url)
    .then(async (mod: PagefindApi) => {
      await mod.options?.({ excerptLength: 24 });
      await mod.init?.();
      return mod;
    })
    .catch(() => null);
  return pfPromise;
}

function getFallback(): Promise<IndexEntry[]> {
  jsonPromise ??= fetch('/search.json')
    .then((r) => (r.ok ? r.json() : []))
    .catch(() => []);
  return jsonPromise;
}

function appendMarkedText(host: HTMLElement, html: string) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  for (const node of tpl.content.childNodes) {
    if (node instanceof HTMLElement && node.tagName === 'MARK') {
      const m = document.createElement('mark');
      m.textContent = node.textContent;
      host.append(m);
    } else {
      host.append(node.textContent ?? '');
    }
  }
}

class MonoCommand extends HTMLElement {
  private controller?: AbortController;
  private timer?: number;

  connectedCallback() {
    if (this.controller) return;
    const dialog = this.querySelector<HTMLDialogElement>('dialog');
    const input = this.querySelector<HTMLInputElement>('[data-cmd-input]');
    const defaults = this.querySelector<HTMLElement>('[data-cmd-default]');
    const status = this.querySelector<HTMLElement>('[data-cmd-status]');
    const results = this.querySelector<HTMLElement>('[data-cmd-results]');
    if (!dialog || !input || !defaults || !status || !results) return;

    this.controller = new AbortController();
    const { signal } = this.controller;

    let reqId = 0;
    let activeIdx = -1;

    const getItems = () => {
      const root = results.hidden ? defaults : results;
      return [...root.querySelectorAll<HTMLElement>('[data-cmd-item]')];
    };

    const highlight = (idx: number, scroll = true) => {
      const items = getItems();
      if (!items.length) {
        activeIdx = -1;
        return;
      }
      activeIdx = (idx + items.length) % items.length;
      items.forEach((el, pos) => el.setAttribute('aria-selected', String(pos === activeIdx)));
      if (scroll) items[activeIdx]?.scrollIntoView({ block: 'nearest' });
    };

    const setMode = (mode: 'default' | 'status' | 'results', msg = '') => {
      defaults.hidden = mode !== 'default';
      results.hidden = mode !== 'results';
      status.hidden = !msg;
      status.textContent = msg;
      if (mode !== 'results') results.replaceChildren();
      requestAnimationFrame(() => highlight(0, false));
    };

    const cancel = () => {
      window.clearTimeout(this.timer);
      reqId += 1;
    };

    const open = () => {
      if (!dialog.open) {
        document.dispatchEvent(new CustomEvent('blog:close-mobile-menu'));
        cancel();
        input.value = '';
        setMode('default');
        dialog.showModal();
      }
      input.focus();
      void getPagefind();
      void getFallback();
    };

    const close = () => {
      if (dialog.open) dialog.close();
    };

    const renderMatches = (
      items: Array<{ url: string; title: string; date?: string; excerptHtml?: string; excerptText?: string }>,
    ) => {
      const nodes = items.map((item, idx) => {
        const a = document.createElement('a');
        a.href = item.url;
        a.className = 'cmd-item cmd-hit';
        a.setAttribute('data-cmd-item', '');
        a.setAttribute('role', 'option');
        a.setAttribute('aria-selected', String(idx === 0));

        const top = document.createElement('div');
        top.className = 'cmd-hit__top';
        const t = document.createElement('span');
        t.className = 'cmd-hit__title';
        t.textContent = item.title;
        top.append(t);

        if (item.date) {
          const d = document.createElement('span');
          d.className = 'cmd-hit__date mono';
          d.textContent = item.date;
          top.append(d);
        }

        const sub = document.createElement('span');
        sub.className = 'cmd-hit__excerpt';
        if (item.excerptHtml) appendMarkedText(sub, item.excerptHtml);
        else sub.textContent = item.excerptText ?? '';

        a.append(top, sub);
        a.addEventListener('pointerenter', () => highlight(idx, false));
        return a;
      });

      results.replaceChildren(...nodes);
      setMode('results');
    };

    const search = async (query: string, id: number) => {
      const alive = () => !signal.aborted && dialog.open && id === reqId;
      const pf = await getPagefind();
      if (!alive()) return;

      if (pf) {
        try {
          const { results: hits } = await pf.search(query);
          if (!alive()) return;
          const loaded = await Promise.all(hits.slice(0, 7).map((h) => h.data()));
          if (!alive()) return;
          if (loaded.length) {
            renderMatches(
              loaded.map((r) => ({
                url: r.url,
                title: r.meta?.title?.trim() || '未命名',
                excerptHtml: r.excerpt,
              })),
            );
            return;
          }
          setMode('status', `没有与「${query}」相关的记录。`);
          return;
        } catch {}
      }

      const fallback = await getFallback();
      if (!alive()) return;
      const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
      const matched = fallback.filter((entry) =>
        terms.every((t) => [entry.title, entry.description, entry.category, ...entry.tags].join(' ').toLowerCase().includes(t)),
      );

      if (matched.length) {
        renderMatches(
          matched.slice(0, 7).map((e) => ({
            url: e.url,
            title: e.title,
            date: e.date,
            excerptText: e.description,
          })),
        );
      } else {
        setMode('status', `没有与「${query}」相关的记录。`);
      }
    };

    const queue = () => {
      cancel();
      const q = input.value.trim();
      if (!q) {
        setMode('default');
        return;
      }
      setMode('status', '检索中…');
      const id = reqId;
      this.timer = window.setTimeout(() => void search(q, id), 110);
    };

    const runAction = async (action: string) => {
      close();
      if (action === 'toggle-theme') {
        const isDark = document.documentElement.classList.contains('dark');
        document.dispatchEvent(new CustomEvent('blog:request-theme', { detail: { theme: isDark ? 'light' : 'dark' } }));
        showToast(isDark ? '已切至浅色' : '已切至深色');
      } else if (action === 'theme-system') {
        document.dispatchEvent(new CustomEvent('blog:request-theme', { detail: { theme: 'system' } }));
        showToast('主题已跟随系统');
      } else if (action.startsWith('season:')) {
        const season = action.slice(7) as SeasonMode;
        document.dispatchEvent(new CustomEvent('blog:season-change', { detail: season }));
        const names: Record<string, string> = { spring: '春', summer: '夏', autumn: '秋', winter: '冬', off: '静' };
        showToast(season === 'off' ? '已关闭背景微景' : `已切换至「${names[season]}」`);
      } else if (action === 'copy-rss') {
        try {
          await navigator.clipboard.writeText(new URL('/rss.xml', location.origin).href);
          showToast('已复制 RSS 链接');
        } catch {}
      } else if (action === 'random-post') {
        const list = await getFallback();
        const pool = list.filter((x) => x.url !== location.pathname);
        const pick = (pool.length ? pool : list)[Math.floor(Math.random() * (pool.length || list.length))];
        if (pick) location.assign(pick.url);
      }
    };

    defaults.querySelectorAll<HTMLElement>('[data-cmd-item]').forEach((el, idx) => {
      el.addEventListener('pointerenter', () => highlight(idx, false), { signal });
    });

    input.addEventListener(
      'input',
      (e) => {
        if (e instanceof InputEvent && e.isComposing) return;
        queue();
      },
      { signal },
    );
    input.addEventListener('compositionend', queue, { signal });

    input.addEventListener(
      'keydown',
      (e) => {
        if (e.isComposing) return;
        const items = getItems();
        if (!items.length) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          highlight(activeIdx + (e.key === 'ArrowDown' ? 1 : -1));
        } else if (e.key === 'Enter' && activeIdx >= 0) {
          e.preventDefault();
          items[activeIdx]?.click();
        }
      },
      { signal },
    );

    dialog.addEventListener(
      'click',
      (e) => {
        if (!(e.target instanceof Element)) return;
        const act = e.target.closest<HTMLElement>('[data-cmd-action]');
        if (act?.dataset.cmdAction) {
          void runAction(act.dataset.cmdAction);
          return;
        }
        if (e.target.closest('[data-cmd-close], a[href]')) {
          close();
          return;
        }
        if (e.target === dialog) {
          const rect = dialog.getBoundingClientRect();
          if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) {
            close();
          }
        }
      },
      { signal },
    );

    dialog.addEventListener('close', cancel, { signal });

    document.addEventListener(
      'click',
      (e) => {
        if (e.target instanceof Element && e.target.closest('[data-cmd-open]')) open();
      },
      { signal },
    );

    document.addEventListener(
      'keydown',
      (e) => {
        if (e.defaultPrevented || e.isComposing || e.altKey) return;
        const hit = (e.metaKey || e.ctrlKey) ? e.key.toLowerCase() === 'k' : e.key === '/';
        if (!hit) return;
        if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]')) return;
        e.preventDefault();
        if (dialog.open) close();
        else open();
      },
      { signal },
    );
  }

  disconnectedCallback() {
    this.controller?.abort();
    this.controller = undefined;
    window.clearTimeout(this.timer);
  }
}

if (!customElements.get('mono-command')) customElements.define('mono-command', MonoCommand);
