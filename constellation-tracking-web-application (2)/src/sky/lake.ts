// A layered lakeside night scene. The photographic shoreline establishes the
// place; procedural stars, moon, water, trees and fireflies keep it alive.
const TAU = Math.PI * 2;
const SYNODIC = 29.530588853;
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14) / 86400000;
const MOON_NAMES = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"];

export type Moon = { phase: number; illumination: number; name: string; rise: number };
export function moonState(date = new Date()): Moon {
  const days = date.getTime() / 86400000 - NEW_MOON;
  const phase = ((days / SYNODIC) % 1 + 1) % 1;
  const illumination = Math.round((1 - Math.cos(phase * TAU)) * 50);
  return { phase, illumination, name: MOON_NAMES[Math.round(phase * 8) % 8], rise: 18 + phase * 24 };
}

const rng = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

type Star = { x: number; y: number; r: number; phase: number; speed: number; tint: string; bright: boolean };
type Tree = { x: number; scale: number; flip: number; sprite: HTMLCanvasElement; depth: number };

export class LakeScene {
  private g: CanvasRenderingContext2D;
  private observer: ResizeObserver;
  private controller = new AbortController();
  private frame = 0;
  private width = 1;
  private height = 1;
  private stars: Star[] = [];
  private milky: HTMLCanvasElement | null = null;
  private trees: Tree[] = [];
  private grassSprite: HTMLCanvasElement | null = null;
  private lake?: HTMLImageElement;
  private reflection?: HTMLImageElement;
  private loaded = false;
  private lying = false;
  private walk = 0;
  private target = 0;
  private gust = 0;
  private last = 0;
  private fireflies = Array.from({ length: 26 }, (_, i) => ({ x: rng(i + 3)(), y: .58 + rng(i + 31)() * .4, p: rng(i + 9)() * TAU, s: .16 + rng(i + 44)() * .3 }));
  onTelescope?: () => void;

  constructor(private canvas: HTMLCanvasElement, private reduceMotion = false) {
    this.g = canvas.getContext("2d", { alpha: false })!;
    this.observer = new ResizeObserver(this.resize);
    this.observer.observe(canvas);
    this.resize();
    void this.load();
    const signal = this.controller.signal;
    canvas.addEventListener("pointerdown", this.down, { signal });
    canvas.addEventListener("pointermove", this.move, { signal });
    canvas.addEventListener("pointerup", this.up, { signal });
    canvas.addEventListener("pointercancel", this.up, { signal });
    canvas.addEventListener("pointerleave", this.leave, { signal });
    this.frame = requestAnimationFrame(this.draw);
  }
  destroy() { this.controller.abort(); this.observer.disconnect(); cancelAnimationFrame(this.frame); }
  setLying(value: boolean) { this.lying = value; }
  setWalk(value: number) { this.target = Math.max(-1, Math.min(1, value)); }
  walkBy(delta: number) { this.target = Math.max(-1, Math.min(1, this.target + delta)); }

  private async load() {
    const image = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
      const node = new Image(); node.decoding = "async"; node.src = src;
      node.onload = () => resolve(node); node.onerror = reject;
    });
    try {
      [this.lake, this.reflection] = await Promise.all([image("/images/lake-night.jpg"), image("/images/lake-reflection.jpg")]);
      this.loaded = true;
      this.paintSky();
    } catch { this.loaded = false; }
  }

  private resize = () => {
    const width = this.canvas.clientWidth || 1, height = this.canvas.clientHeight || 1;
    const ratio = Math.max(1, Math.min(window.devicePixelRatio || 1, 2, 2800 / Math.max(width, height)));
    this.canvas.width = Math.round(width * ratio); this.canvas.height = Math.round(height * ratio);
    this.width = width; this.height = height;
    this.g.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.stars = [];
    const random = rng(1791);
    const count = width < 700 ? 560 : 1250;
    for (let i = 0; i < count; i++) {
      const y = Math.pow(random(), 1.35) * .74;
      this.stars.push({
        x: random(), y, r: .35 + random() * random() * 1.5,
        phase: random() * TAU, speed: .5 + random() * 1.9,
        tint: ["#ffffff", "#cfe0ff", "#fff2d9", "#e6d6ff"][Math.floor(random() * 4)],
        bright: random() > .965,
      });
    }
    this.milky = this.makeMilky();
    this.grassSprite = this.makeGrass();
    this.trees = this.makeTrees();
    this.paintSky();
  };

  private makeMilky() {
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(this.width); canvas.height = Math.ceil(this.height);
    const g = canvas.getContext("2d")!;
    const random = rng(77);
    for (let i = 0; i < 90; i++) {
      const x = (random() * 1.25 - .1) * this.width, y = random() * this.height * .5;
      const radius = (30 + random() * 150) * Math.min(1, this.width / 1200);
      const glow = g.createRadialGradient(x, y, 0, x, y, radius);
      glow.addColorStop(0, `rgba(150,140,220,${.026 + random() * .028})`);
      glow.addColorStop(.55, "rgba(110,120,205,.012)");
      glow.addColorStop(1, "rgba(40,40,110,0)");
      g.fillStyle = glow; g.beginPath(); g.arc(x, y, radius, 0, TAU); g.fill();
    }
    return canvas;
  }

  private makeGrass() {
    const canvas = document.createElement("canvas");
    canvas.width = 460; canvas.height = 260;
    const g = canvas.getContext("2d")!;
    const random = rng(421);
    for (let i = 0; i < 240; i++) {
      const x = random() * 460, height = 45 + random() * 190, lean = (random() - .5) * 62;
      g.strokeStyle = `rgba(${12 + random() * 16},${20 + random() * 22},${28 + random() * 20},${.5 + random() * .5})`;
      g.lineWidth = .6 + random() * 1.5;
      g.beginPath(); g.moveTo(x, 260);
      g.quadraticCurveTo(x + lean * .25, 260 - height * .55, x + lean, 260 - height);
      g.stroke();
    }
    return canvas;
  }

  private makeTree(seed: number, width: number, height: number) {
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    const g = canvas.getContext("2d")!;
    const random = rng(seed);
    // A clean, layered pine silhouette. Keep the trunk and branches entirely
    // inside the canvas so it can be composed as a crisp foreground layer.
    const cx = width * .5;
    const baseY = height - 4;
    g.fillStyle = "#03070e";
    g.beginPath();
    g.moveTo(cx - width * .02, baseY); g.lineTo(cx - width * .008, height * .3);
    g.lineTo(cx + width * .008, height * .3); g.lineTo(cx + width * .02, baseY);
    g.closePath(); g.fill();
    const tiers = 11;
    for (let i = 0; i < tiers; i++) {
      const t = i / (tiers - 1);
      const y = height * (.05 + t * .86);
      const half = width * (.035 + t * .36) * (.9 + random() * .16);
      const lower = height * (.055 + random() * .02);
      const shade = 4 + Math.floor(random() * 5);
      g.fillStyle = `rgb(${shade},${shade + 6},${shade + 10})`;
      g.beginPath();
      g.moveTo(cx, y - height * .055);
      for (let side of [-1, 1]) {
        g.lineTo(cx + side * half * .56, y + lower * .34);
        g.lineTo(cx + side * half, y + lower);
        g.lineTo(cx + side * half * .4, y + lower * .62);
      }
      g.closePath(); g.fill();
      g.fillStyle = `rgba(${9 + random() * 7},${18 + random() * 9},${22 + random() * 10},.5)`;
      g.beginPath();
      g.ellipse(cx + (random() - .5) * half, y + lower * .7, half * .5, lower * .18, 0, 0, TAU);
      g.fill();
    }
    return canvas;
  }

  private makeTrees() {
    const base = Math.min(this.width, this.height * 1.5);
    return [
      { x: -.02, scale: 1.18, flip: 1, depth: .18, sprite: this.makeTree(3, 520, 700) },
      { x: 1.02, scale: 1.26, flip: -1, depth: .2, sprite: this.makeTree(11, 540, 730) },
      { x: .1, scale: .82, flip: 1, depth: .32, sprite: this.makeTree(29, 430, 600) },
      { x: .92, scale: .76, flip: -1, depth: .34, sprite: this.makeTree(41, 410, 570) },
    ].map(tree => ({ ...tree, scale: tree.scale * base / 620 })) as Tree[];
  }

  private paintSky() {
    const { g, width: w, height: h } = this;
    const sky = g.createLinearGradient(0, 0, 0, h * .8);
    sky.addColorStop(0, "#02030d");
    sky.addColorStop(.42, "#060b22");
    sky.addColorStop(.72, "#0b1230");
    sky.addColorStop(1, "#131a38");
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
  }

  private down = (event: PointerEvent) => {
    this.canvas.setPointerCapture(event.pointerId);
    this.origin = { x: event.clientX, y: event.clientY, walk: this.target };
    this.moving = true;
  };
  private origin: { x: number; y: number; walk: number } | null = null;
  private moving = false;
  private move = (event: PointerEvent) => {
    if (!this.moving || !this.origin) return;
    this.canvas.style.cursor = "grabbing";
    this.target = Math.max(-1, Math.min(1, this.origin.walk + (event.clientX - this.origin.x) / (this.width * .55)));
  };
  private leave = () => { this.moving = false; this.canvas.style.cursor = "ew-resize"; };
  private up = (event: PointerEvent) => {
    const dragged = this.origin ? Math.abs(event.clientX - this.origin.x) > 6 : false;
    this.moving = false;
    this.leave();
    if (!dragged && this.hitTelescope(event.clientX, event.clientY)) this.onTelescope?.();
  };

  private telescopeSpot() {
    const horizon = this.horizon();
    return { x: this.width * .79 - this.walk * this.width * .09, y: horizon - this.width * .014, scale: Math.max(.7, Math.min(1.35, this.width / 1200)) };
  }
  private horizon() { return this.height * (this.lying ? .965 : .625); }
  hitTelescope(x: number, y: number) {
    const spot = this.telescopeSpot();
    return Math.abs(x - spot.x) < 105 * spot.scale && y > spot.y - 190 * spot.scale && y < spot.y + 26 * spot.scale;
  }

  private draw = (now: number) => {
    this.frame = requestAnimationFrame(this.draw);
    if (document.hidden || this.canvas.offsetParent === null) return;
    const delta = Math.min(64, now - (this.last || now)); this.last = now;
    const time = this.reduceMotion ? 0 : now / 1000;
    this.walk += (this.target - this.walk) * Math.min(1, delta / 85);
    this.gust = .45 + .3 * Math.sin(time * .31) + .16 * Math.sin(time * 1.13 + 1.7) + .09 * Math.sin(time * 2.7);
    this.render(time);
  };

  private render(time: number) {
    const { g, width: w, height: h } = this;
    const horizon = this.horizon();
    const moon = moonState();
    const clock = new Date();
    const hours = clock.getHours() + clock.getMinutes() / 60;
    const arc = ((hours - 12) / 24 + .5) % 1;
    const moonX = w * (.18 + arc * .64);
    const moonY = horizon - h * (.62 - Math.sin(arc * Math.PI) * .46) * (this.lying ? .78 : 1);
    const skyShift = this.lying ? h * .3 : 0;

    // Sky, generated stars and a soft Milky Way.
    if (this.loaded && this.lake) {
      const drift = this.walk * w * .012;
      const cover = Math.max(w / this.lake.width, h / this.lake.height) * 1.06;
      g.save();
      g.translate(w / 2 + drift, horizon + skyShift);
      g.scale(cover, cover);
      g.drawImage(this.lake, -this.lake.width / 2, -this.lake.height * .54);
      g.restore();
      const veil = g.createLinearGradient(0, 0, 0, horizon + skyShift);
      veil.addColorStop(0, "rgba(2,4,15,.88)");
      veil.addColorStop(.55, "rgba(3,6,20,.52)");
      veil.addColorStop(1, "rgba(6,10,28,.06)");
      g.fillStyle = veil; g.fillRect(0, 0, w, horizon + skyShift);
    } else this.paintSky();

    if (this.milky) {
      g.save(); g.globalAlpha = .85; g.drawImage(this.milky, 0, skyShift * .4); g.restore();
    }
    for (const star of this.stars) {
      const y = star.y * horizon * (this.lying ? 1.42 : 1) + skyShift * star.y * .45;
      if (y > horizon + skyShift) continue;
      const twinkle = .62 + .38 * Math.sin(time * star.speed + star.phase);
      const alpha = (.28 + star.r * .4) * twinkle;
      g.globalAlpha = Math.min(1, alpha);
      g.fillStyle = star.tint;
      const size = star.r * (star.bright ? 2 : 1.2);
      g.fillRect(star.x * w, y, size, size);
      if (star.bright) {
        g.globalAlpha = alpha * .55;
        g.fillRect(star.x * w - size * 3, y + size / 2, size * 7, .7);
        g.fillRect(star.x * w + size / 2, y - size * 3, .7, size * 7);
      }
    }
    g.globalAlpha = 1;

    this.drawMoon(g, moonX, moonY, Math.max(23, Math.min(46, w * .03)), moon, time);

    // Distant ridge: soft, feathered forest rather than a hard silhouette.
    const ridgeRandom = rng(918);
    const ridgeHeight = Math.max(16, h * .035);
    for (let layer = 0; layer < 3; layer++) {
      const base = horizon - layer * 3;
      g.save();
      g.beginPath(); g.moveTo(-4, horizon + 6);
      const step = 32;
      let previous = base;
      for (let x = -4; x <= w + step; x += step) {
        const target = base - ridgeHeight * (.25 + ridgeRandom() * (.7 - layer * .12)) - (layer === 0 ? ridgeHeight * .8 : 0);
        previous = previous * .55 + target * .45;
        g.lineTo(x, previous);
      }
      g.lineTo(w + 4, horizon + 6); g.closePath();
      g.fillStyle = layer === 0 ? "rgba(6,12,22,.94)" : layer === 1 ? "rgba(9,17,31,.82)" : "rgba(14,24,44,.6)";
      g.shadowColor = "rgba(24,40,72,.45)"; g.shadowBlur = 18;
      g.fill(); g.restore();
    }
    const treeline = g.createLinearGradient(0, horizon - ridgeHeight, 0, horizon + 4);
    treeline.addColorStop(0, "rgba(12,22,38,0)"); treeline.addColorStop(1, "rgba(15,27,46,.62)");
    g.fillStyle = treeline; g.fillRect(0, horizon - ridgeHeight, w, ridgeHeight + 4);

    g.save();
    const water = g.createLinearGradient(0, horizon, 0, h);
    water.addColorStop(0, "#0b1424"); water.addColorStop(.3, "#081120"); water.addColorStop(1, "#03070f");
    g.fillStyle = water; g.fillRect(0, horizon, w, h - horizon);
    if (this.reflection) {
      g.globalAlpha = .42;
      const ratio = Math.max(w / this.reflection.width, (h - horizon) / this.reflection.height) * 1.1;
      g.drawImage(this.reflection, w / 2 - this.reflection.width * ratio / 2, horizon - 8, this.reflection.width * ratio, this.reflection.height * ratio);
      g.globalAlpha = 1;
    }
    // Moon path and wind-driven ripple lines.
    const reflectX = moonX + this.walk * w * .02;
    g.save();
    g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 26; i++) {
      const t = i / 26;
      const y = horizon + 8 + Math.pow(t, 1.7) * (h - horizon) * .9;
      const spread = (12 + t * w * .05) * (.55 + .45 * Math.sin(time * 1.5 + i * 1.7));
      const alpha = (.055 + .055 * Math.sin(time * 1.1 + i)) * (1 - t * .55);
      g.fillStyle = `rgba(188,206,255,${Math.max(0, alpha)})`;
      g.beginPath();
      g.ellipse(reflectX + Math.sin(time * .8 + i) * (3 + t * 14), y, spread, Math.max(1, 2 + t * 4), 0, 0, TAU);
      g.fill();
    }
    g.lineWidth = .7;
    for (let i = 0; i < 46; i++) {
      const y = horizon + 6 + Math.pow(i / 46, 1.8) * (h - horizon) * .94;
      const spread = 18 + i * 7;
      const offset = Math.sin(time * (1.4 + i * .02) + i) * (4 + this.gust * 9);
      g.strokeStyle = `rgba(108,132,180,${.05 + .05 * Math.sin(time + i)})`;
      g.beginPath(); g.moveTo(reflectX - spread + offset, y); g.lineTo(reflectX + spread + offset, y); g.stroke();
    }
    g.restore();

    // Mist drifting over the water.
    for (let i = 0; i < 4; i++) {
      const y = horizon + (h - horizon) * (.05 + i * .16);
      const x = ((time * (2.5 + i) + i * 280) % (w + 500)) - 250;
      const fog = g.createRadialGradient(x, y, 0, x, y, 280 + i * 50);
      fog.addColorStop(0, `rgba(140,158,205,${.032 + i * .008})`); fog.addColorStop(1, "rgba(120,140,200,0)");
      g.fillStyle = fog; g.beginPath(); g.ellipse(x, y, 300 + i * 60, 32 + i * 6, 0, 0, TAU); g.fill();
    }

    for (const tree of this.trees) {
      const layer = tree.depth * 3;
      const parallax = this.walk * w * tree.depth * .34;
      const sway = Math.sin(time * (.7 + layer * .22) + tree.x * 9) * this.gust * 3.1;
      const tilt = Math.sin(time * (.9 + layer * .15) + tree.x * 4) * this.gust * .0045;
      // Far trees sit on the opposite shore; near trees frame the scene.
      const isNear = tree.depth < .25;
      const targetHeight = isNear ? h * .99 : h * .19;
      const scale = targetHeight / tree.sprite.height;
      const x = tree.x * w - parallax + (isNear ? 0 : Math.sin(tree.x * 30) * w * .02);
      const y = horizon + 8 + (isNear ? h * (this.lying ? .03 : .01) : -targetHeight * .16);
      g.save();
      g.translate(x, y);
      g.rotate(tilt);
      g.scale(tree.flip * scale, scale);
      g.drawImage(tree.sprite, -tree.sprite.width / 2 + sway, -tree.sprite.height);
      g.restore();
    }

    // Foreground reeds, drawn in two wind-driven bands.
    if (this.grassSprite) {
      const span = w * .34;
      for (let i = 0; i < 4; i++) {
        const x = ((i * span + w * .1) - this.walk * w * .22 * (1 + i * .2)) % (w + span) - span * .3;
        const height = (this.lying ? .4 : .85) * h * .3;
        const sway = Math.sin(time * 1.3 + i * 1.9) * this.gust * 9;
        g.save(); g.globalAlpha = .92;
        g.drawImage(this.grassSprite, x + sway, h - height, span, height);
        g.restore();
      }
    }

    this.drawTelescope(time);
    for (const fly of this.fireflies) {
      const x = ((fly.x + Math.sin(time * fly.s + fly.p) * .035) % 1) * w;
      const y = (fly.y + Math.cos(time * fly.s * .7 + fly.p) * .014) * h;
      const pulse = Math.max(0, Math.sin(time * 1.2 + fly.p * 5));
      g.fillStyle = `rgba(214,236,170,${pulse * .8})`;
      g.beginPath(); g.arc(x, y, 1.5, 0, TAU); g.fill();
      const glow = g.createRadialGradient(x, y, 0, x, y, 9);
      glow.addColorStop(0, `rgba(206,240,170,${pulse * .22})`); glow.addColorStop(1, "rgba(180,230,150,0)");
      g.fillStyle = glow; g.beginPath(); g.arc(x, y, 9, 0, TAU); g.fill();
    }

    const vignette = g.createRadialGradient(w / 2, horizon * .7, h * .25, w / 2, horizon * .7, Math.max(w, h) * .82);
    vignette.addColorStop(0, "rgba(0,0,0,0)"); vignette.addColorStop(1, "rgba(1,3,10,.72)");
    g.fillStyle = vignette; g.fillRect(0, 0, w, h);
  }

  private drawMoon(g: CanvasRenderingContext2D, x: number, y: number, radius: number, moon: Moon, time: number) {
    const glow = g.createRadialGradient(x, y, radius * .6, x, y, radius * 7);
    glow.addColorStop(0, "rgba(196,214,255,.20)"); glow.addColorStop(.4, "rgba(150,175,255,.07)"); glow.addColorStop(1, "rgba(90,120,255,0)");
    g.fillStyle = glow; g.beginPath(); g.arc(x, y, radius * 7, 0, TAU); g.fill();
    g.save();
    g.beginPath(); g.arc(x, y, radius, 0, TAU); g.clip();
    const disc = g.createRadialGradient(x - radius * .3, y - radius * .3, radius * .1, x, y, radius);
    disc.addColorStop(0, "#fdfbf0"); disc.addColorStop(.65, "#e6e6dc"); disc.addColorStop(1, "#b9c1cf");
    g.fillStyle = disc; g.beginPath(); g.arc(x, y, radius, 0, TAU); g.fill();
    const random = rng(501);
    for (let i = 0; i < 26; i++) {
      g.fillStyle = `rgba(116,124,140,${.1 + random() * .16})`;
      g.beginPath(); g.arc(x + (random() - .5) * radius * 1.6, y + (random() - .5) * radius * 1.6, radius * (.04 + random() * .17), 0, TAU); g.fill();
    }
    const angle = moon.phase * TAU;
    const shadowX = x + Math.sin(angle) * radius * 1.04;
    g.globalCompositeOperation = "destination-out";
    g.beginPath(); g.arc(shadowX, y, radius * .995, 0, TAU); g.fill();
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = .18;
    g.strokeStyle = "#9fb3d8"; g.lineWidth = .5;
    g.beginPath(); g.arc(x - radius * .35, y, radius * 1.02, -1.2, 1.2); g.stroke();
    g.restore();
    g.globalAlpha = 1;
  }

  private drawTelescope(time: number) {
    const spot = this.telescopeSpot();
    const g = this.g, s = spot.scale, x = spot.x, y = spot.y;
    g.save(); g.translate(x, y); g.scale(s, s);
    g.strokeStyle = "#0a0f18"; g.fillStyle = "#080d15"; g.lineWidth = 5; g.lineCap = "round";
    g.beginPath(); g.moveTo(0, 0); g.lineTo(-24, 16); g.moveTo(0, 0); g.lineTo(28, 15); g.moveTo(0, 0); g.lineTo(4, 18); g.stroke();
    g.lineWidth = 7; g.beginPath(); g.moveTo(0, 2); g.lineTo(-2, -74); g.stroke();
    g.save(); g.translate(-4, -104); g.rotate(-.5);
    g.fillStyle = "#0b1220"; g.beginPath(); g.roundRect(-15, -16, 150, 34, 15); g.fill();
    g.fillStyle = "#101a2c"; g.beginPath(); g.roundRect(-19, -18, 26, 38, 8); g.fill();
    g.fillStyle = "#1b2741"; g.beginPath(); g.roundRect(118, -20, 20, 42, 7); g.fill();
    g.fillStyle = "rgba(180,205,255,.20)"; g.beginPath(); g.roundRect(122, -16, 12, 12, 4); g.fill();
    g.restore();
    g.fillStyle = "#0b111c"; g.beginPath(); g.roundRect(-14, -88, 24, 16, 5); g.fill();
    g.fillStyle = "rgba(186,205,255,.3)"; g.beginPath(); g.arc(14, -100, 2.2, 0, TAU); g.fill();
    g.globalAlpha = .18 + .1 * Math.sin(time * .9);
    g.strokeStyle = "#a8c2ff"; g.lineWidth = 1;
    g.beginPath(); g.arc(x - this.walk * this.width * .09, y, 120 * s, 0, TAU); g.stroke();
    g.restore();
  }
}
