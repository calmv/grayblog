import type { WalineInstance } from '@waline/client';

import { showToast } from './motion/reveal';

interface LocalComment {
  id: string;
  nick: string;
  body: string;
  date: string;
  replyTo?: string;
}

const DEFAULT_SAMPLES: LocalComment[] = [
  {
    id: 'sample-1',
    nick: '陈默',
    body: '极简黑白灰的排版读起来很舒服，悬停列表时其余条目柔和退隐的细节很克制。',
    date: '2026.12.18',
  },
  {
    id: 'sample-2',
    nick: '且见',
    replyTo: '陈默',
    body: '谢谢来访，留白和节奏也是反反复复调出来的。',
    date: '2026.12.18',
  },
];

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}

class MonoComments extends HTMLElement {
  private controller?: AbortController;
  private observer?: IntersectionObserver;
  private instance?: WalineInstance;

  connectedCallback() {
    if (this.controller) return;
    this.controller = new AbortController();
    const { signal } = this.controller;
    const { mode, server, path } = this.dataset;
    if (!path) return;

    if (mode === 'preview') {
      this.mountPreview(path, signal);
      return;
    }

    const host = this.querySelector<HTMLElement>('#waline');
    if (!host || !server) return;

    let mountPromise: Promise<void> | undefined;
    const mountWaline = () => {
      if (mountPromise) return mountPromise;
      mountPromise = (async () => {
        try {
          const { init } = await import('@waline/client');
          if (signal.aborted) return;
          this.instance =
            init({
              el: host,
              serverURL: server,
              path,
              lang: 'zh-CN',
              dark: 'html.dark',
              login: 'enable',
              requiredMeta: ['nick', 'mail'],
              pageSize: 10,
              noRss: true,
              noCopyright: true,
              comment: false,
              pageview: false,
              emoji: false,
              search: false,
              imageUploader: false,
              commentSorting: 'latest',
            }) ?? undefined;
        } catch {
          if (!signal.aborted) host.textContent = '评论加载失败，请稍后刷新。';
        }
      })();
      return mountPromise;
    };

    // 隐藏式博主登录暗门：连续点击「评论」标题 5 次触发登录弹窗（访客界面完全不显示「登录」按钮）
    const heading = this.closest('.comments')?.querySelector<HTMLElement>('#comments-heading');
    let tapCount = 0;
    let lastTap = 0;
    heading?.addEventListener(
      'click',
      async () => {
        const now = Date.now();
        tapCount = now - lastTap <= 1500 ? tapCount + 1 : 1;
        lastTap = now;
        if (tapCount < 5) return;
        tapCount = 0;
        await mountWaline();
        const loginBtn = host.querySelector<HTMLButtonElement>('.wl-info button[type="button"].wl-btn');
        if (loginBtn) {
          loginBtn.click();
          return;
        }
        if (host.querySelector('.wl-login-info')) {
          showToast('当前已登录博主账号');
        }
      },
      { signal },
    );

    if (!('IntersectionObserver' in window)) {
      void mountWaline();
      return;
    }

    this.observer = new IntersectionObserver(
      (entries, io) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        void mountWaline();
      },
      { rootMargin: '320px 0px' },
    );
    this.observer.observe(this);
  }

  private mountPreview(path: string, signal: AbortSignal) {
    const form = this.querySelector<HTMLFormElement>('[data-c-form]');
    const listEl = this.querySelector<HTMLElement>('[data-c-list]');
    const replyTag = this.querySelector<HTMLElement>('[data-c-reply-tag]');
    const replyToLabel = this.querySelector<HTMLElement>('[data-c-reply-to]');
    const cancelReply = this.querySelector<HTMLButtonElement>('[data-c-cancel-reply]');
    if (!form || !listEl) return;

    const storageKey = `preview-comments:${path}`;
    let replyTo: string | undefined;

    const readList = (): LocalComment[] => {
      try {
        const raw = localStorage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {}
      return [...DEFAULT_SAMPLES];
    };

    const saveList = (items: LocalComment[]) => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(items));
      } catch {}
    };

    const setReply = (nick?: string) => {
      replyTo = nick;
      if (replyTag && replyToLabel) {
        replyTag.hidden = !nick;
        replyToLabel.textContent = nick ? `回复 @${nick}` : '';
      }
    };

    const render = () => {
      const items = readList();
      listEl.replaceChildren();
      for (const item of items) {
        const row = document.createElement('article');
        row.className = 'c-item';

        const content = document.createElement('div');
        const meta = document.createElement('div');
        meta.className = 'c-meta';

        const author = document.createElement('span');
        author.className = 'c-author';
        author.textContent = item.nick;

        const right = document.createElement('span');
        right.className = 'c-meta-right';

        const time = document.createElement('time');
        time.className = 'mono';
        time.textContent = item.date;

        const replyBtn = document.createElement('button');
        replyBtn.type = 'button';
        replyBtn.className = 'c-reply-btn';
        replyBtn.textContent = '回复';
        replyBtn.addEventListener('click', () => {
          setReply(item.nick);
          form.querySelector<HTMLTextAreaElement>('textarea')?.focus();
        });

        right.append(time, replyBtn);
        meta.append(author, right);

        const body = document.createElement('p');
        body.className = 'c-text';
        if (item.replyTo) {
          const mention = document.createElement('span');
          mention.className = 'c-mention';
          mention.textContent = `@${item.replyTo}`;
          body.append(mention);
        }
        body.append(document.createTextNode(item.body));

        content.append(meta, body);
        row.append(content);
        listEl.append(row);
      }
    };

    cancelReply?.addEventListener('click', () => setReply(undefined), { signal });

    form.addEventListener(
      'submit',
      (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const nick = String(fd.get('nick') ?? '').trim();
        const body = String(fd.get('body') ?? '').trim();
        if (!nick || !body) return;

        const next: LocalComment = {
          id: String(Date.now()),
          nick,
          body,
          date: todayStr(),
          ...(replyTo ? { replyTo } : {}),
        };
        const list = [next, ...readList()];
        saveList(list);
        form.reset();
        setReply(undefined);
        render();
        showToast('评论已提交（本地预览）');
      },
      { signal },
    );

    render();
  }

  disconnectedCallback() {
    this.controller?.abort();
    this.controller = undefined;
    this.observer?.disconnect();
    this.observer = undefined;
    this.instance?.destroy();
    this.instance = undefined;
  }
}

if (!customElements.get('mono-comments')) customElements.define('mono-comments', MonoComments);
