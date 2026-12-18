import { showToast } from './reveal';

/**
 * 四季 × 昼夜 8 景实时物理动态背景引擎 (<season-ambient>)
 *
 * 春 · 昼：风絮落瓣（慢镜头斜拂，纤巧 V 缺口樱瓣） | 春 · 夜：夜瓣微影
 * 夏 · 昼：竹影斑驳（传统画竹「竹节分枝 + 个/介字非对称披叶」多簇双层景深） | 夏 · 夜：静夜微萤
 * 秋 · 昼：疏叶清风（8–12.5px 精致银杏与细脉叶，极缓钟摆） | 秋 · 夜：秋夜落影
 * 冬 · 昼：素雪轻尘 | 冬 · 夜：静夜细雪（保持原有从容速度）
 */

export type SeasonMode = 'auto' | 'spring' | 'summer' | 'autumn' | 'winter' | 'off';
export type ActiveSeason = 'spring' | 'summer' | 'autumn' | 'winter';

export const SEASON_LABELS: Record<SeasonMode, string> = {
  auto: '时令',
  spring: '春',
  summer: '夏',
  autumn: '秋',
  winter: '冬',
  off: '静',
};

function getSceneToast(season: ActiveSeason | 'off', dark: boolean): string {
  if (season === 'off') return '静 · 已关闭背景微景';
  if (season === 'spring') return dark ? '春 · 夜瓣微影' : '春 · 风絮落瓣';
  if (season === 'summer') return dark ? '夏 · 静夜微萤' : '夏 · 竹影斑驳';
  if (season === 'autumn') return dark ? '秋 · 秋夜落影' : '秋 · 疏叶清风';
  return dark ? '冬 · 静夜细雪' : '冬 · 素雪轻尘';
}

export function detectCurrentSeason(date = new Date()): ActiveSeason {
  const month = date.getMonth() + 1;
  if (month >= 3 && month <= 5) return 'spring';
  if (month >= 6 && month <= 8) return 'summer';
  if (month >= 9 && month <= 11) return 'autumn';
  return 'winter';
}

export function resolveSeason(mode: SeasonMode): ActiveSeason | 'off' {
  if (mode === 'off') return 'off';
  if (mode === 'auto') return detectCurrentSeason();
  return mode;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  angle: number;
  spin: number;
  phase: number;
  freq: number;
  amp: number;
  depth: number;
  kind: number;
  side: -1 | 1;
}

/** 确定性伪随机数，保证每簇竹影形态自然不规则、但每次打开结构稳定优雅 */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface CulmSpec {
  /** 竹竿起止点与微弯控制点 */
  points: Array<[number, number]>;
  baseWidth: number;
  /** 从每个竹节生出的侧枝方向偏好（弧度） */
  twigSide: number;
  leafBiasAngle: number;
  density: number;
}

/**
 * 离屏绘制具有真实植物形态的「庭院细竹」：
 * - 分段竹竿 + 细微竹节突起
 * - 竹节处非对称分叉出纤细小枝
 * - 叶片依国画「个字 / 介字 / 破风」不规则长短披垂，叶基微收、中前段修长尖削
 */
function createOrganicBamboo(
  width: number,
  height: number,
  blurPx: number,
  seed: number,
  culms: CulmSpec[],
): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = width;
  off.height = height;
  const c = off.getContext('2d');
  if (!c) return off;

  const rand = mulberry32(seed);
  c.save();
  if (blurPx > 0) c.filter = `blur(${blurPx}px)`;
  c.fillStyle = 'rgb(20 20 18 / 92%)';
  c.strokeStyle = 'rgb(20 20 18 / 80%)';
  c.lineCap = 'round';
  c.lineJoin = 'round';

  // 单片真竹叶：短叶柄 -> 18%处渐宽 -> 细长剑形微弯渐尖
  const drawTrueBambooLeaf = (
    x: number,
    y: number,
    length: number,
    maxWidth: number,
    angle: number,
    curve: number,
  ) => {
    c.save();
    c.translate(x, y);
    c.rotate(angle);

    // 极细短叶柄
    c.lineWidth = 0.7;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(4.5, 0);
    c.stroke();

    // 非对称弧形剑叶
    const sx = 4;
    const tipX = sx + length;
    const tipY = curve;
    c.beginPath();
    c.moveTo(sx, 0);
    c.bezierCurveTo(
      sx + length * 0.16,
      -maxWidth * 1.05,
      sx + length * 0.56,
      -maxWidth * 0.55 + curve * 0.35,
      tipX,
      tipY,
    );
    c.bezierCurveTo(
      sx + length * 0.52,
      maxWidth * 0.45 + curve * 0.45,
      sx + length * 0.18,
      maxWidth * 0.92,
      sx,
      0,
    );
    c.closePath();
    c.fill();
    c.restore();
  };

  // 在枝梢按「个 / 介 / 二叶错落」自然排布 2–4 片长短各异的竹叶
  const drawLeafCluster = (x: number, y: number, dirAngle: number, scale: number) => {
    // 典型非对称倾角组合（避免等间距扇形）
    const patterns = [
      [-0.52, -0.08, 0.38],            // 「个」字三叶（疏密不等）
      [-0.64, -0.18, 0.14, 0.62],      // 「介」字四叶（中密外疏）
      [-0.36, 0.24],                   // 双叶轻撇
      [-0.48, 0.05, 0.42],             // 破风斜撇
    ];
    const pat = patterns[Math.floor(rand() * patterns.length)]!;

    for (let i = 0; i < pat.length; i += 1) {
      const jitter = (rand() - 0.5) * 0.16;
      const a = dirAngle + pat[i]! + jitter;
      // 每片叶子的长短、宽窄、弯弧独立随机变化
      const len = (30 + rand() * 38) * scale;
      const wid = (3.4 + rand() * 2.6) * scale;
      const bendSign = Math.cos(a) >= 0 ? 1 : -1;
      const curve = bendSign * (3 + rand() * 11) * scale;
      // 微移起点，使叶片像沿枝节前后错落着生而非全挤在一个圆点上
      const offsetAlong = (i - 1) * (3 + rand() * 4);
      const lx = x + Math.cos(dirAngle) * offsetAlong;
      const ly = y + Math.sin(dirAngle) * offsetAlong;
      drawTrueBambooLeaf(lx, ly, len, wid, a, curve);
    }
  };

  for (const culm of culms) {
    const pts = culm.points;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const [x0, y0] = pts[i]!;
      const [x1, y1] = pts[i + 1]!;
      const t = i / Math.max(1, pts.length - 1);
      const w = culm.baseWidth * (1 - t * 0.42);
      const segAngle = Math.atan2(y1 - y0, x1 - x0);

      // 竹节段（轻微自然弧度）
      const mx = (x0 + x1) / 2 + (rand() - 0.5) * 5;
      const my = (y0 + y1) / 2 + (rand() - 0.5) * 5;
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(x0, y0);
      c.quadraticCurveTo(mx, my, x1, y1);
      c.stroke();

      // 细微竹节突起横痕
      if (i > 0) {
        const perp = segAngle + Math.PI / 2;
        const nr = w * 0.95 + 0.8;
        c.lineWidth = Math.max(1.2, w * 0.72);
        c.beginPath();
        c.moveTo(x0 - Math.cos(perp) * nr, y0 - Math.sin(perp) * nr);
        c.lineTo(x0 + Math.cos(perp) * nr, y0 + Math.sin(perp) * nr);
        c.stroke();
      }

      // 从竹节交互生出 1–2 根纤细小竹枝 + 非对称叶簇
      const twigCount = rand() < culm.density ? 2 : 1;
      for (let k = 0; k < twigCount; k += 1) {
        const sideSign = k === 0 ? culm.twigSide : -culm.twigSide * 0.75;
        const twigAngle = segAngle + sideSign * (0.42 + rand() * 0.36);
        const twigLen = 28 + rand() * 38;
        const tx = x1 + Math.cos(twigAngle) * twigLen;
        const ty = y1 + Math.sin(twigAngle) * twigLen;
        const tcx = (x1 + tx) / 2 + (rand() - 0.5) * 10;
        const tcy = (y1 + ty) / 2 + 4 + rand() * 8;

        c.lineWidth = Math.max(0.75, w * 0.44);
        c.beginPath();
        c.moveTo(x1, y1);
        c.quadraticCurveTo(tcx, tcy, tx, ty);
        c.stroke();

        // 枝中段偶生一小簇
        if (rand() > 0.45) {
          drawLeafCluster(
            (x1 + tx) * 0.55,
            (y1 + ty) * 0.55,
            culm.leafBiasAngle + (rand() - 0.5) * 0.5,
            0.72 + rand() * 0.22,
          );
        }

        // 枝梢生一簇错落竹叶
        drawLeafCluster(
          tx,
          ty,
          culm.leafBiasAngle + (rand() - 0.5) * 0.55,
          0.78 + rand() * 0.28,
        );
      }
    }
  }

  c.restore();
  return off;
}

interface BambooSprites {
  tlNear: HTMLCanvasElement;
  tlFar: HTMLCanvasElement;
  mlMid: HTMLCanvasElement;
  trMid: HTMLCanvasElement;
  brNear: HTMLCanvasElement;
  brFar: HTMLCanvasElement;
}

function buildBambooSprites(): BambooSprites {
  // 左上近簇：两根修长带节竹枝斜垂，个/介字不规则细叶
  const tlNear = createOrganicBamboo(380, 380, 1.5, 101, [
    {
      points: [[-8, 12], [58, 52], [126, 98], [186, 152]],
      baseWidth: 2.2,
      twigSide: 1,
      leafBiasAngle: 0.92,
      density: 0.72,
    },
    {
      points: [[42, -8], [118, 26], [192, 62], [248, 96]],
      baseWidth: 1.6,
      twigSide: 1,
      leafBiasAngle: 0.58,
      density: 0.55,
    },
  ]);

  // 左上远影：更柔焦 4.8px 散影，与近簇交错形成日光斑驳
  const tlFar = createOrganicBamboo(400, 400, 4.8, 207, [
    {
      points: [[-10, 58], [66, 104], [142, 156], [208, 212]],
      baseWidth: 2.4,
      twigSide: 1,
      leafBiasAngle: 1.05,
      density: 0.6,
    },
    {
      points: [[88, -10], [164, 34], [238, 86]],
      baseWidth: 1.8,
      twigSide: -1,
      leafBiasAngle: 0.72,
      density: 0.5,
    },
  ]);

  // 左中下孤枝：斜斜探出一小截细竹破对称
  const mlMid = createOrganicBamboo(280, 260, 2.8, 319, [
    {
      points: [[-10, 168], [52, 134], [114, 106], [164, 88]],
      baseWidth: 1.6,
      twigSide: 1,
      leafBiasAngle: 0.35,
      density: 0.55,
    },
  ]);

  // 右上清垂枝：从右上斜挂数簇疏朗细叶
  const trMid = createOrganicBamboo(320, 300, 2.4, 433, [
    {
      points: [[328, 16], [254, 52], [184, 96], [128, 146]],
      baseWidth: 1.8,
      twigSide: -1,
      leafBiasAngle: 2.18,
      density: 0.62,
    },
  ]);

  // 右下近簇：自右下角斜向上伸展的两枝带节细竹
  const brNear = createOrganicBamboo(380, 380, 1.6, 547, [
    {
      points: [[388, 355], [316, 298], [248, 236], [188, 168]],
      baseWidth: 2.2,
      twigSide: 1,
      leafBiasAngle: -2.42,
      density: 0.72,
    },
    {
      points: [[322, 390], [256, 336], [184, 286], [122, 250]],
      baseWidth: 1.65,
      twigSide: -1,
      leafBiasAngle: -2.75,
      density: 0.55,
    },
  ]);

  // 右下远影：4.8px 柔焦远影
  const brFar = createOrganicBamboo(400, 400, 4.8, 659, [
    {
      points: [[408, 315], [326, 260], [242, 204], [168, 152]],
      baseWidth: 2.4,
      twigSide: -1,
      leafBiasAngle: -2.25,
      density: 0.6,
    },
  ]);

  return { tlNear, tlFar, mlMid, trMid, brNear, brFar };
}

let sharedBamboo: BambooSprites | undefined;
let sharedParticles: Particle[] = [];
let sharedSeedKey = '';

class SeasonAmbient extends HTMLElement {
  private canvas?: HTMLCanvasElement;
  private ctx?: CanvasRenderingContext2D | null;
  private controller?: AbortController;
  private raf = 0;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private mode: SeasonMode = 'auto';
  private active: ActiveSeason | 'off' = 'winter';
  private dark = false;
  private lastTs = 0;

  connectedCallback() {
    if (this.controller) return;
    this.controller = new AbortController();
    const { signal } = this.controller;

    this.canvas = this.querySelector('canvas') ?? undefined;
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.appendChild(this.canvas);
    }
    this.ctx = this.canvas.getContext('2d');

    try {
      const saved = localStorage.getItem('season-mode') as SeasonMode | null;
      if (saved && saved in SEASON_LABELS) this.mode = saved;
    } catch {}

    this.dark = document.documentElement.classList.contains('dark');
    this.active = resolveSeason(this.mode);
    this.syncButtons();

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onResize = () => this.resize();
    this.resize(false);

    window.addEventListener('resize', onResize, { passive: true, signal });
    document.addEventListener('visibilitychange', () => this.checkLoop(), { signal });
    reducedMotion.addEventListener('change', () => this.checkLoop(), { signal });

    document.addEventListener(
      'blog:theme-change',
      () => {
        requestAnimationFrame(() => {
          const nextDark = document.documentElement.classList.contains('dark');
          if (nextDark !== this.dark) {
            this.dark = nextDark;
            this.fadeTransition(() => this.seedParticles(true));
          }
        });
      },
      { signal },
    );

    document.addEventListener(
      'blog:season-change',
      (event) => {
        const nextMode = (event as CustomEvent<SeasonMode>).detail;
        if (!nextMode || !(nextMode in SEASON_LABELS)) return;
        this.setMode(nextMode, false);
      },
      { signal },
    );

    document.addEventListener(
      'click',
      (event) => {
        const btn = (event.target as Element | null)?.closest<HTMLElement>('[data-season-cycle]');
        if (!btn) return;
        const order: SeasonMode[] = ['spring', 'summer', 'autumn', 'winter', 'off'];
        const idx = order.indexOf(this.active);
        const next = order[(idx + 1) % order.length]!;
        this.setMode(next, true);
      },
      { signal },
    );

    document.addEventListener(
      'astro:before-swap',
      (event) => {
        const nextDoc = (event as Event & { newDocument?: Document }).newDocument;
        if (!nextDoc) return;
        const label = this.active === 'off' ? '静' : SEASON_LABELS[this.active];
        nextDoc.querySelectorAll<HTMLElement>('[data-season-label]').forEach((el) => {
          el.textContent = label;
        });
      },
      { signal },
    );

    // 若为跨页持久挂载且环境未变，直接沿用原粒子坐标与进度，零突变继续绘制
    this.seedParticles(false);
    this.checkLoop();
  }

  private setMode(nextMode: SeasonMode, announce: boolean) {
    this.mode = nextMode;
    try {
      if (nextMode === 'auto') localStorage.removeItem('season-mode');
      else localStorage.setItem('season-mode', nextMode);
    } catch {}

    this.active = resolveSeason(nextMode);
    this.syncButtons();
    if (announce) showToast(getSceneToast(this.active, this.dark));
    this.fadeTransition(() => {
      this.seedParticles(true);
      this.checkLoop();
    });
  }

  private fadeTransition(onMidpoint: () => void) {
    if (!this.canvas) {
      onMidpoint();
      return;
    }
    this.canvas.style.opacity = '0';
    window.setTimeout(() => {
      onMidpoint();
      if (this.canvas) this.canvas.style.opacity = this.active === 'off' ? '0' : '1';
    }, 220);
  }

  private syncButtons() {
    const label = this.active === 'off' ? '静' : SEASON_LABELS[this.active];
    document.querySelectorAll<HTMLElement>('[data-season-label]').forEach((el) => {
      el.textContent = label;
    });
    document.documentElement.dataset.season = this.active;
  }

  private resize(reseed = true) {
    if (!this.canvas || !this.ctx) return;
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
    const nextW = this.clientWidth || document.documentElement.clientWidth || window.innerWidth;
    const nextH = this.clientHeight || window.innerHeight;
    const pixelW = Math.floor(nextW * nextDpr);
    const pixelH = Math.floor(nextH * nextDpr);

    this.dpr = nextDpr;
    this.width = nextW;
    this.height = nextH;

    // 仅在画布像素尺寸真正变化时重置缓冲区，杜绝切页时清空画布引起闪烁
    if (this.canvas.width !== pixelW || this.canvas.height !== pixelH) {
      this.canvas.width = pixelW;
      this.canvas.height = pixelH;
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      if (reseed) this.seedParticles(true);
    }
  }

  private pickSideX(side: -1 | 1): number {
    // 移动端全屏柔和分布（侧重左右边缘），桌面端聚拢在 736px 正文栏之外的两侧留白
    if (this.width < 900) {
      const band = this.width * 0.36;
      return side === -1 ? Math.random() * band : this.width - Math.random() * band;
    }
    const safeHalf = 376;
    const leftEdge = Math.max(56, this.width / 2 - safeHalf);
    const rightStart = Math.min(this.width - 56, this.width / 2 + safeHalf);
    if (side === -1) return Math.random() * leftEdge;
    return rightStart + Math.random() * (this.width - rightStart);
  }

  private centerMaskAlpha(x: number): number {
    // 移动端保留柔和清晰可见度（中间略淡、两侧清晰），绝不隐身
    if (this.width < 900) {
      const distNorm = Math.abs(x - this.width / 2) / (this.width / 2);
      return 0.45 + 0.45 * distNorm;
    }
    const dist = Math.abs(x - this.width / 2);
    const safeHalf = 374;
    const fadeBand = 76;
    if (dist <= safeHalf) return 0;
    if (dist >= safeHalf + fadeBand) return 1;
    const t = (dist - safeHalf) / fadeBand;
    return t * t * (3 - 2 * t);
  }

  private seedParticles(force: boolean) {
    const mobile = this.width < 900;
    const key = `${this.active}:${this.dark}:${mobile}`;

    if (this.active === 'off') {
      sharedParticles = [];
      sharedSeedKey = key;
      return;
    }

    if (this.active === 'summer' && !this.dark) {
      sharedBamboo ??= buildBambooSprites();
      sharedParticles = [];
      sharedSeedKey = key;
      return;
    }

    if (!force && sharedSeedKey === key && sharedParticles.length > 0) {
      return;
    }

    sharedSeedKey = key;
    sharedParticles = [];

    if (this.active === 'spring') {
      // 春：略增至 16（移动端 8），保持从容慢镜头柔风斜飘
      const count = mobile ? 8 : 16;
      for (let i = 0; i < count; i += 1) {
        const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
        const depth = Math.random();
        const isFluff = i >= count - 3;
        sharedParticles.push({
          x: this.pickSideX(side),
          y: Math.random() * this.height,
          vx: isFluff ? 0.13 + depth * 0.12 : 0.18 + depth * 0.18,
          vy: isFluff ? 0.035 + depth * 0.045 : 0.065 + depth * 0.085,
          size: isFluff ? 2.6 + depth * 1.8 : 4.6 + depth * 3.4,
          alpha: isFluff ? 0.22 + depth * 0.14 : 0.2 + depth * 0.16,
          angle: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 0.0075,
          phase: Math.random() * Math.PI * 2,
          freq: 0.007 + Math.random() * 0.0055,
          amp: 0.1 + Math.random() * 0.09,
          depth,
          kind: isFluff ? 1 : 0,
          side,
        });
      }
      return;
    }

    if (this.active === 'summer') {
      // 夏·夜：静夜微萤（移动端也清晰可见）
      const count = mobile ? 6 : 10;
      for (let i = 0; i < count; i += 1) {
        const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
        const depth = Math.random();
        sharedParticles.push({
          x: this.pickSideX(side),
          y: this.height * (0.12 + Math.random() * 0.76),
          vx: (Math.random() - 0.5) * 0.16,
          vy: (Math.random() - 0.5) * 0.12,
          size: 1.4 + depth * 1.4,
          alpha: 0.48 + depth * 0.4,
          angle: Math.random() * Math.PI * 2,
          spin: 0.004 + Math.random() * 0.006,
          phase: Math.random() * Math.PI * 2,
          freq: 0.009 + Math.random() * 0.01,
          amp: 0.14,
          depth,
          kind: 0,
          side,
        });
      }
      return;
    }

    if (this.active === 'autumn') {
      // 秋：略增至 12（移动端 7），保持 8–12.5px 精巧尺度与极缓钟摆
      const count = mobile ? 7 : 12;
      for (let i = 0; i < count; i += 1) {
        const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
        const depth = Math.random();
        sharedParticles.push({
          x: this.pickSideX(side),
          y: Math.random() * this.height,
          vx: 0,
          vy: 0.105 + depth * 0.105,
          size: 8.2 + depth * 4.3,
          alpha: 0.17 + depth * 0.14,
          angle: (Math.random() - 0.5) * 0.5,
          spin: 0,
          phase: Math.random() * Math.PI * 2,
          freq: 0.0072 + Math.random() * 0.0042,
          amp: 0.22 + depth * 0.18,
          depth,
          kind: i % 2,
          side,
        });
      }
      return;
    }

    if (this.active === 'winter') {
      // 冬：保持原有从容速度，移动端数量提升至 18 使效果清晰可感
      const count = mobile ? 18 : 34;
      for (let i = 0; i < count; i += 1) {
        const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
        const depth = Math.random();
        sharedParticles.push({
          x: this.pickSideX(side),
          y: Math.random() * this.height,
          vx: (Math.random() - 0.5) * 0.12,
          vy: 0.18 + depth * 0.36,
          size: 1.1 + depth * 2.3,
          alpha: this.dark ? 0.16 + depth * 0.26 : 0.18 + depth * 0.22,
          angle: 0,
          spin: 0,
          phase: Math.random() * Math.PI * 2,
          freq: 0.007 + Math.random() * 0.008,
          amp: 0.14,
          depth,
          kind: 0,
          side,
        });
      }
    }
  }

  private checkLoop() {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const shouldRun = !document.hidden && !reduced && this.active !== 'off';

    if (!shouldRun) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      if (this.ctx) this.ctx.clearRect(0, 0, this.width, this.height);
      return;
    }

    if (!this.raf) {
      this.lastTs = performance.now();
      this.raf = requestAnimationFrame((ts) => this.tick(ts));
    }
  }

  private tick(ts: number) {
    const dt = Math.min(2.2, (ts - this.lastTs) / 16.67);
    this.lastTs = ts;

    if (this.ctx) {
      this.ctx.clearRect(0, 0, this.width, this.height);
      if (this.active === 'spring') this.drawSpring(this.ctx, dt, ts);
      else if (this.active === 'summer') this.drawSummer(this.ctx, dt, ts);
      else if (this.active === 'autumn') this.drawAutumn(this.ctx, dt, ts);
      else if (this.active === 'winter') this.drawWinter(this.ctx, dt);
    }

    this.raf = requestAnimationFrame((next) => this.tick(next));
  }

  private drawSpring(ctx: CanvasRenderingContext2D, dt: number, ts: number) {
    const fill = this.dark ? '230, 226, 228' : '150, 142, 140';
    const edge = this.dark ? '245, 242, 244' : '122, 116, 114';
    const gust = 0.08 * Math.sin(ts * 0.00028);

    for (const p of sharedParticles) {
      p.phase += p.freq * dt;
      p.x += (p.vx + gust + Math.cos(p.phase) * 0.06) * dt;
      p.y += (p.vy + Math.sin(p.phase) * p.amp) * dt;
      p.angle += p.spin * dt;

      if (p.x > this.width + 24) {
        p.x = -16;
        p.y = Math.random() * this.height * 0.85;
      } else if (p.y > this.height + 24 || p.y < -32) {
        p.y = -14;
        p.x = this.pickSideX(p.side);
      }

      const mask = this.centerMaskAlpha(p.x);
      if (mask <= 0.01) continue;

      if (p.kind === 1) {
        const a = p.alpha * mask;
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * 1.8);
        grad.addColorStop(0, `rgba(${fill}, ${a.toFixed(3)})`);
        grad.addColorStop(1, `rgba(${fill}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 1.8, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      const flip = 0.45 + 0.55 * Math.abs(Math.cos(ts * 0.0005 + p.phase));
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.scale(1, flip);

      const s = p.size;
      ctx.beginPath();
      ctx.moveTo(0, s * 0.82);
      ctx.bezierCurveTo(-s * 0.92, s * 0.32, -s * 0.88, -s * 0.72, -s * 0.24, -s * 0.82);
      ctx.lineTo(0, -s * 0.48);
      ctx.lineTo(s * 0.24, -s * 0.82);
      ctx.bezierCurveTo(s * 0.88, -s * 0.72, s * 0.92, s * 0.32, 0, s * 0.82);
      ctx.closePath();

      ctx.fillStyle = `rgba(${fill}, ${(p.alpha * mask).toFixed(3)})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(${edge}, ${(p.alpha * 0.4 * mask).toFixed(3)})`;
      ctx.lineWidth = 0.5;
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawSummer(ctx: CanvasRenderingContext2D, dt: number, ts: number) {
    if (!this.dark) {
      if (!sharedBamboo) return;
      const { tlNear, tlFar, mlMid, trMid, brNear, brFar } = sharedBamboo;

      const w1 = Math.sin(ts * 0.00046) * 0.028 + Math.sin(ts * 0.00019) * 0.014;
      const w2 = Math.sin(ts * 0.00034 + 1.35) * 0.022 + Math.cos(ts * 0.00015) * 0.012;
      const w3 = Math.cos(ts * 0.00041 + 2.4) * 0.026 + Math.sin(ts * 0.00017) * 0.013;
      const dapple = 0.88 + 0.12 * Math.sin(ts * 0.00031);

      // 移动端：在左上与右下角轻柔渲染两簇精巧极淡竹影，清晰不遮字
      if (this.width < 900) {
        const mScale = Math.min(0.62, Math.max(0.46, this.width / 720));
        ctx.save();
        ctx.globalAlpha = 0.085;
        ctx.translate(-12, -8);
        ctx.rotate(w1);
        ctx.scale(mScale, mScale);
        ctx.drawImage(tlNear, 0, 0);
        ctx.restore();

        ctx.save();
        ctx.globalAlpha = 0.08;
        ctx.translate(this.width + 12, this.height + 8);
        ctx.rotate(w3);
        ctx.scale(mScale, mScale);
        ctx.drawImage(brNear, -brNear.width, -brNear.height);
        ctx.restore();
        return;
      }

      // 桌面端：基于 736px 正文栏外侧留白宽度自适应缩放，四缘五簇错落生斑驳
      const marginW = Math.max(0, (this.width - 740) / 2);
      const scale = Math.min(1.02, Math.max(0.58, marginW / 300));

      // 1. 左上远影 + 近簇（竹节分枝与远景交错生日光斑驳）
      ctx.save();
      ctx.globalAlpha = 0.068 * dapple;
      ctx.translate(-14, -8);
      ctx.rotate(w2);
      ctx.scale(scale * 1.04, scale * 1.04);
      ctx.drawImage(tlFar, 0, 0);
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = 0.138;
      ctx.translate(-8, -6);
      ctx.rotate(w1);
      ctx.scale(scale, scale);
      ctx.drawImage(tlNear, 0, 0);
      ctx.restore();

      // 2. 左中下小簇（破对称）
      ctx.save();
      ctx.globalAlpha = 0.092 * (1.88 - dapple);
      ctx.translate(-8, this.height * 0.56);
      ctx.rotate(w3 * 0.85);
      ctx.scale(scale * 0.9, scale * 0.9);
      ctx.drawImage(mlMid, 0, 0);
      ctx.restore();

      // 3. 右上清垂簇
      ctx.save();
      ctx.globalAlpha = 0.1 * dapple;
      ctx.translate(this.width + 8, this.height * 0.04);
      ctx.rotate(-w2 * 0.95);
      ctx.scale(scale * 0.92, scale * 0.92);
      ctx.drawImage(trMid, -trMid.width, 0);
      ctx.restore();

      // 4. 右下远影 + 近簇
      ctx.save();
      ctx.globalAlpha = 0.065 * (1.88 - dapple);
      ctx.translate(this.width + 14, this.height + 8);
      ctx.rotate(-w2 * 0.9);
      ctx.scale(scale * 1.04, scale * 1.04);
      ctx.drawImage(brFar, -brFar.width, -brFar.height);
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = 0.132;
      ctx.translate(this.width + 8, this.height + 6);
      ctx.rotate(w3);
      ctx.scale(scale, scale);
      ctx.drawImage(brNear, -brNear.width, -brNear.height);
      ctx.restore();
      return;
    }

    // 夏·夜：静夜微萤
    for (const p of sharedParticles) {
      p.phase += p.freq * dt;
      p.angle += p.spin * dt;
      p.x += (p.vx + Math.cos(p.angle) * 0.12) * dt;
      p.y += (p.vy + Math.sin(p.angle * 0.85) * 0.1) * dt;

      if (p.y < 24) p.vy = Math.abs(p.vy);
      if (p.y > this.height - 24) p.vy = -Math.abs(p.vy);
      if (p.x < 12 || p.x > this.width - 12) p.vx = -p.vx;

      const mask = this.centerMaskAlpha(p.x);
      if (mask <= 0.01) continue;

      const pulse = 0.22 + 0.78 * (0.5 + 0.5 * Math.sin(p.phase));
      const a = p.alpha * pulse * mask;
      const haloR = p.size * 6.5;

      const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, haloR);
      grad.addColorStop(0, `rgba(244, 239, 224, ${(a * 0.92).toFixed(3)})`);
      grad.addColorStop(0.28, `rgba(243, 238, 220, ${(a * 0.28).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(243, 238, 220, 0)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, haloR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawAutumn(ctx: CanvasRenderingContext2D, dt: number, ts: number) {
    const fill = this.dark ? '194, 196, 200' : '148, 140, 128';
    const vein = this.dark ? '224, 226, 230' : '108, 100, 90';

    for (const p of sharedParticles) {
      p.phase += p.freq * dt;
      const swayVel = Math.cos(p.phase) * p.amp;
      p.x += swayVel * dt;
      p.y += p.vy * (0.78 + 0.32 * Math.abs(Math.cos(p.phase))) * dt;
      p.angle = -Math.sin(p.phase) * 0.44;

      if (p.y > this.height + 28) {
        p.y = -24;
        p.x = this.pickSideX(p.side);
      }

      const mask = this.centerMaskAlpha(p.x);
      if (mask <= 0.01) continue;

      const tilt = 0.74 + 0.26 * Math.cos(ts * 0.00038 + p.phase);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.scale(1, tilt);

      const s = p.size;
      ctx.fillStyle = `rgba(${fill}, ${(p.alpha * mask).toFixed(3)})`;
      ctx.strokeStyle = `rgba(${vein}, ${(p.alpha * 0.72 * mask).toFixed(3)})`;
      ctx.lineWidth = 0.7;
      ctx.lineCap = 'round';

      if (p.kind === 0) {
        ctx.beginPath();
        ctx.moveTo(0, s * 0.34);
        ctx.bezierCurveTo(-s * 0.92, s * 0.14, -s * 0.92, -s * 0.7, -s * 0.08, -s * 0.65);
        ctx.lineTo(0, -s * 0.32);
        ctx.lineTo(s * 0.08, -s * 0.65);
        ctx.bezierCurveTo(s * 0.92, -s * 0.7, s * 0.92, s * 0.14, 0, s * 0.34);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, s * 0.32);
        ctx.quadraticCurveTo(s * 0.07, s * 0.68, s * 0.16, s * 0.9);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(-s * 0.95, 0);
        ctx.bezierCurveTo(-s * 0.34, -s * 0.4, s * 0.34, -s * 0.4, s * 0.95, 0);
        ctx.bezierCurveTo(s * 0.34, s * 0.4, -s * 0.34, s * 0.4, -s * 0.95, 0);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-s * 1.15, 0);
        ctx.lineTo(s * 0.72, 0);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawWinter(ctx: CanvasRenderingContext2D, dt: number) {
    const rgb = this.dark ? '238, 240, 244' : '142, 146, 152';

    for (const p of sharedParticles) {
      p.phase += p.freq * dt;
      p.x += (p.vx + Math.sin(p.phase) * 0.14) * dt;
      p.y += p.vy * dt;

      if (p.y > this.height + 12) {
        p.y = -10;
        p.x = this.pickSideX(p.side);
      }

      const mask = this.centerMaskAlpha(p.x);
      if (mask <= 0.01) continue;

      const a = p.alpha * mask;
      const r = p.size;
      const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 1.9);
      grad.addColorStop(0, `rgba(${rgb}, ${a.toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(${rgb}, ${(a * 0.55).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${rgb}, 0)`);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  disconnectedCallback() {
    this.controller?.abort();
    this.controller = undefined;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }
}

if (!customElements.get('season-ambient')) {
  customElements.define('season-ambient', SeasonAmbient);
}
