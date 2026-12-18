/**
 * 文章列表「悬浮底托 + 兄弟柔化」微交互 (<list-spotlight>)
 * 悬停任意一行时，单块极浅圆角底托平滑滑入该行背后，其余条目柔和退隐至较低透明度。
 */

class ListSpotlight extends HTMLElement {
  private controller?: AbortController;

  connectedCallback() {
    if (this.controller) return;
    this.controller = new AbortController();
    const { signal } = this.controller;

    const slab = this.querySelector<HTMLElement>('[data-spotlight-slab]');
    if (!slab) return;

    let visible = false;

    const moveTo = (row: HTMLElement) => {
      const top = row.offsetTop;
      const height = row.offsetHeight;
      if (!visible) {
        slab.style.transition = 'opacity 200ms var(--ease-out-quint)';
        slab.style.height = `${height}px`;
        slab.style.transform = `translate3d(0, ${top}px, 0)`;
        void slab.offsetHeight;
        slab.style.transition = '';
        slab.style.opacity = '1';
        visible = true;
      } else {
        slab.style.height = `${height}px`;
        slab.style.transform = `translate3d(0, ${top}px, 0)`;
        slab.style.opacity = '1';
      }
      this.classList.add('is-hovering');
    };

    const hide = () => {
      visible = false;
      slab.style.opacity = '0';
      this.classList.remove('is-hovering');
    };

    this.addEventListener(
      'pointerover',
      (e) => {
        const row = (e.target as Element | null)?.closest<HTMLElement>('[data-spotlight-item]');
        if (row && this.contains(row)) moveTo(row);
      },
      { signal },
    );

    this.addEventListener(
      'focusin',
      (e) => {
        const row = (e.target as Element | null)?.closest<HTMLElement>('[data-spotlight-item]');
        if (row && this.contains(row)) moveTo(row);
      },
      { signal },
    );

    this.addEventListener('pointerleave', hide, { signal });
    this.addEventListener(
      'focusout',
      (e) => {
        if (!this.contains(e.relatedTarget as Node | null)) hide();
      },
      { signal },
    );
  }

  disconnectedCallback() {
    this.controller?.abort();
    this.controller = undefined;
  }
}

if (!customElements.get('list-spotlight')) {
  customElements.define('list-spotlight', ListSpotlight);
}
