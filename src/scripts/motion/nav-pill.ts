/**
 * 顶栏共享磁吸滑动底托 (<nav-pill>)
 * 指针扫过任意导航项时，单块背景胶囊平滑滑行至对应位置；移开后柔和落回当前激活项。
 */

class NavPill extends HTMLElement {
  private controller?: AbortController;

  connectedCallback() {
    if (this.controller) return;
    this.controller = new AbortController();
    const { signal } = this.controller;

    const slider = this.querySelector<HTMLElement>('[data-nav-slider]');
    const items = [...this.querySelectorAll<HTMLElement>('[data-nav-item]')];
    if (!slider || !items.length) return;

    const getActive = () => items.find((el) => el.classList.contains('is-active')) ?? null;

    const moveTo = (target: HTMLElement | null, immediate = false) => {
      if (!target) {
        slider.style.opacity = '0';
        return;
      }
      if (immediate) slider.style.transition = 'none';
      slider.style.opacity = '1';
      slider.style.width = `${target.offsetWidth}px`;
      slider.style.transform = `translate3d(${target.offsetLeft}px, 0, 0)`;
      if (immediate) {
        void slider.offsetHeight;
        slider.style.transition = '';
      }
    };

    moveTo(getActive(), true);

    items.forEach((item) => {
      item.addEventListener('pointerenter', () => moveTo(item), { signal });
      item.addEventListener('focus', () => moveTo(item), { signal });
    });

    this.addEventListener('pointerleave', () => moveTo(getActive()), { signal });
    this.addEventListener(
      'focusout',
      (e) => {
        if (!this.contains(e.relatedTarget as Node | null)) moveTo(getActive());
      },
      { signal },
    );

    window.addEventListener('resize', () => moveTo(getActive(), true), { passive: true, signal });
  }

  disconnectedCallback() {
    this.controller?.abort();
    this.controller = undefined;
  }
}

if (!customElements.get('nav-pill')) {
  customElements.define('nav-pill', NavPill);
}
