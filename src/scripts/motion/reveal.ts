/**
 * 切页零顿挫渐显控制器 + 全局轻提示（Toast）
 * - 首屏可见元素同步直接就位（无二次隐藏闪动），确保切页瞬间干脆稳定；
 * - 仅对视口下方的长页面区块在滚动进入时赋予柔和微升显影。
 */

let observer: IntersectionObserver | undefined;

export function showToast(message: string) {
  const el = document.getElementById('mono-toast');
  if (!el) return;
  el.textContent = message;
  el.setAttribute('data-open', 'true');
  window.clearTimeout(Number(el.dataset.timer || 0));
  el.dataset.timer = String(window.setTimeout(() => el.removeAttribute('data-open'), 2000));
}

function revealAboveFoldSync(doc: Document) {
  const nodes = doc.querySelectorAll<HTMLElement>('[data-reveal]');
  for (const el of nodes) {
    // 站内切页前直接点亮新文档内元素，彻底消除换页后短暂空白或二次淡入顿挫
    el.classList.add('is-revealed');
  }
}

export function initReveal() {
  observer?.disconnect();
  const nodes = [...document.querySelectorAll<HTMLElement>('[data-reveal]:not(.is-revealed)')];
  if (!nodes.length) return;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || !('IntersectionObserver' in window)) {
    nodes.forEach((n) => n.classList.add('is-revealed'));
    return;
  }

  observer = new IntersectionObserver(
    (entries, io) => {
      let i = 0;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target as HTMLElement;
        el.style.setProperty('--reveal-delay', `${Math.min(i * 30, 150)}ms`);
        el.classList.add('is-revealed');
        io.unobserve(el);
        i += 1;
      }
    },
    { rootMargin: '0px 0px -3% 0px', threshold: 0.02 },
  );

  for (const el of nodes) {
    if (el.getBoundingClientRect().top < window.innerHeight * 0.98) {
      el.classList.add('is-revealed');
    } else {
      observer.observe(el);
    }
  }
}

document.addEventListener('astro:before-swap', (event) => {
  const swapEvent = event as Event & {
    newDocument?: Document;
    viewTransition?: { ready?: Promise<void>; skipTransition?: () => void };
  };
  if (!document.documentElement.hasAttribute('data-theme-transition') && swapEvent.viewTransition) {
    swapEvent.viewTransition.ready?.catch(() => {});
    swapEvent.viewTransition.skipTransition?.();
  }
  if (swapEvent.newDocument) {
    revealAboveFoldSync(swapEvent.newDocument);
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      swapEvent.newDocument.getElementById('main')?.setAttribute('data-pane-enter', '');
    }
  }
});

document.addEventListener('astro:after-swap', () => {
  const main = document.getElementById('main');
  if (!main?.hasAttribute('data-pane-enter')) return;
  const clear = () => main.removeAttribute('data-pane-enter');
  main.addEventListener('animationend', clear, { once: true });
  window.setTimeout(clear, 160);
});

document.addEventListener('astro:page-load', initReveal);
if (document.readyState !== 'loading') initReveal();
