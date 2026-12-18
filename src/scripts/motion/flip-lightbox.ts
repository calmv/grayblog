/**
 * FLIP 原位缩放图片灯箱 (<flip-lightbox>)
 * 点击正文图片时从原图精确坐标平滑放大至视口中央，关闭时原路丝滑缩回原位。
 */

class FlipLightbox extends HTMLElement {
  private controller?: AbortController;
  private overlay?: HTMLElement;
  private activeSource?: HTMLImageElement;
  private animating = false;

  connectedCallback() {
    if (this.controller) return;
    this.controller = new AbortController();
    const { signal } = this.controller;

    document.addEventListener(
      'click',
      (event) => {
        const img = (event.target as Element | null)?.closest<HTMLImageElement>('[data-essay-body] img');
        if (!img || this.animating) return;
        this.open(img);
      },
      { signal },
    );

    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape' && this.overlay) {
          event.preventDefault();
          this.close();
        }
      },
      { signal },
    );
  }

  private open(source: HTMLImageElement) {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const first = source.getBoundingClientRect();
    if (!first.width || !first.height) return;

    this.activeSource = source;
    this.animating = true;

    const overlay = document.createElement('div');
    overlay.className = 'flip-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', '图片预览');

    const clone = document.createElement('img');
    clone.src = source.currentSrc || source.src;
    clone.alt = source.alt;
    clone.className = 'flip-image';

    const captionText = source.closest('figure')?.querySelector('figcaption')?.textContent?.trim() || source.alt;
    const caption = document.createElement('p');
    caption.className = 'flip-caption';
    caption.textContent = captionText;
    if (!captionText) caption.hidden = true;

    overlay.append(clone, caption);
    document.body.appendChild(overlay);
    this.overlay = overlay;

    // 计算目标居中尺寸（Last）
    const padX = Math.min(48, window.innerWidth * 0.06);
    const padY = Math.min(64, window.innerHeight * 0.09);
    const maxW = window.innerWidth - padX * 2;
    const maxH = window.innerHeight - padY * 2;
    const ratio = (source.naturalWidth || first.width) / (source.naturalHeight || first.height);

    let targetW = maxW;
    let targetH = targetW / ratio;
    if (targetH > maxH) {
      targetH = maxH;
      targetW = targetH * ratio;
    }

    const lastLeft = (window.innerWidth - targetW) / 2;
    const lastTop = (window.innerHeight - targetH) / 2;

    clone.style.width = `${targetW}px`;
    clone.style.height = `${targetH}px`;
    clone.style.left = `${lastLeft}px`;
    clone.style.top = `${lastTop}px`;

    // Invert：将克隆体先精准对齐到原图坐标与大小
    const dx = first.left - lastLeft;
    const dy = first.top - lastTop;
    const sx = first.width / targetW;
    const sy = first.height / targetH;

    source.style.visibility = 'hidden';

    if (!reduced) {
      clone.style.transition = 'none';
      clone.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})`;
      void clone.offsetHeight;
      clone.style.transition = 'transform 380ms var(--ease-out-expo), border-radius 380ms var(--ease-out-expo)';
    }

    requestAnimationFrame(() => {
      overlay.classList.add('is-open');
      clone.style.transform = 'translate3d(0, 0, 0) scale(1)';
      window.setTimeout(() => {
        this.animating = false;
      }, reduced ? 0 : 380);
    });

    overlay.addEventListener('click', () => this.close(), { once: true });
  }

  private close() {
    if (!this.overlay || !this.activeSource || this.animating) return;
    const overlay = this.overlay;
    const source = this.activeSource;
    const clone = overlay.querySelector<HTMLImageElement>('.flip-image');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.animating = true;
    overlay.classList.remove('is-open');

    const finish = () => {
      source.style.visibility = '';
      overlay.remove();
      this.overlay = undefined;
      this.activeSource = undefined;
      this.animating = false;
    };

    if (!clone || reduced) {
      finish();
      return;
    }

    const back = source.getBoundingClientRect();
    const curLeft = parseFloat(clone.style.left);
    const curTop = parseFloat(clone.style.top);
    const curW = parseFloat(clone.style.width);
    const curH = parseFloat(clone.style.height);

    clone.style.transition = 'transform 300ms var(--ease-out-expo)';
    clone.style.transform = `translate3d(${back.left - curLeft}px, ${back.top - curTop}px, 0) scale(${back.width / curW}, ${back.height / curH})`;

    window.setTimeout(finish, 310);
  }

  disconnectedCallback() {
    this.controller?.abort();
    this.controller = undefined;
    if (this.activeSource) this.activeSource.style.visibility = '';
    this.overlay?.remove();
    this.overlay = undefined;
    this.activeSource = undefined;
  }
}

if (!customElements.get('flip-lightbox')) {
  customElements.define('flip-lightbox', FlipLightbox);
}
