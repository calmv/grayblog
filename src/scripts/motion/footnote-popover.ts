/**
 * 脚注悬浮预览气泡 (<footnote-popover>)
 * 桌面端悬停/聚焦即刻浮现，移动端/触屏点击脚注角标直接原位弹出气泡，不打断长文阅读。
 */

class FootnotePopover extends HTMLElement {
  private controller?: AbortController;
  private bubble?: HTMLElement;
  private hideTimer?: number;
  private activeRef?: HTMLAnchorElement;

  connectedCallback() {
    if (this.controller) return;
    this.controller = new AbortController();
    const { signal } = this.controller;

    const body = document.querySelector<HTMLElement>('[data-essay-body]');
    if (!body) return;

    const refs = [...body.querySelectorAll<HTMLAnchorElement>('a[data-footnote-ref]')];
    if (!refs.length) return;

    const pop = document.createElement('div');
    pop.className = 'fn-popover';
    pop.setAttribute('role', 'tooltip');
    pop.hidden = true;
    document.body.appendChild(pop);
    this.bubble = pop;

    const clearHide = () => window.clearTimeout(this.hideTimer);
    const hideNow = () => {
      clearHide();
      this.activeRef = undefined;
      pop.classList.remove('is-visible');
      window.setTimeout(() => {
        if (!pop.classList.contains('is-visible')) pop.hidden = true;
      }, 180);
    };

    const scheduleHide = () => {
      clearHide();
      this.hideTimer = window.setTimeout(hideNow, 160);
    };

    const showFor = (ref: HTMLAnchorElement) => {
      const hash = ref.getAttribute('href')?.replace(/^#/, '');
      if (!hash) return;
      const target = document.getElementById(decodeURIComponent(hash));
      if (!target) return;

      const clone = target.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('[data-footnote-backref]').forEach((el) => el.remove());
      const text = clone.textContent?.trim();
      if (!text) return;

      clearHide();
      this.activeRef = ref;
      pop.textContent = `[${ref.textContent?.trim() || '*'}] ${text}`;
      pop.hidden = false;

      const rect = ref.getBoundingClientRect();
      const popRect = pop.getBoundingClientRect();
      const margin = 14;
      let left = rect.left + rect.width / 2 - popRect.width / 2;
      left = Math.max(margin, Math.min(window.innerWidth - popRect.width - margin, left));

      let top = rect.top - popRect.height - 10;
      if (top < 64) top = rect.bottom + 10;

      pop.style.left = `${Math.round(left)}px`;
      pop.style.top = `${Math.round(top)}px`;
      requestAnimationFrame(() => pop.classList.add('is-visible'));
    };

    refs.forEach((ref) => {
      ref.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'mouse') showFor(ref);
      }, { signal });
      ref.addEventListener('focus', () => showFor(ref), { signal });
      ref.addEventListener('pointerleave', (e) => {
        if (e.pointerType === 'mouse') scheduleHide();
      }, { signal });
      ref.addEventListener('blur', scheduleHide, { signal });
      ref.addEventListener('click', (e) => {
        e.preventDefault();
        if (this.activeRef === ref && pop.classList.contains('is-visible')) hideNow();
        else showFor(ref);
      }, { signal });
    });

    document.addEventListener(
      'click',
      (e) => {
        if (pop.hidden) return;
        const target = e.target as Element | null;
        if (target?.closest('a[data-footnote-ref]') || target?.closest('.fn-popover')) return;
        hideNow();
      },
      { signal },
    );

    pop.addEventListener('pointerenter', clearHide, { signal });
    pop.addEventListener('pointerleave', scheduleHide, { signal });
    window.addEventListener('scroll', scheduleHide, { passive: true, signal });
  }

  disconnectedCallback() {
    this.controller?.abort();
    this.controller = undefined;
    window.clearTimeout(this.hideTimer);
    this.bubble?.remove();
    this.bubble = undefined;
  }
}

if (!customElements.get('footnote-popover')) {
  customElements.define('footnote-popover', FootnotePopover);
}
