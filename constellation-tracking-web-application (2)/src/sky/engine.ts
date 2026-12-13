import { appearance, type Star, stars, DEG } from "./catalog";
import { azimuthDelta, type Camera, clamp, ease, fitFigure, HOME, type Layout, layoutFor, MAX_ZOOM, MIN_ZOOM, mix, type Point, Projection, wrap } from "./geometry";
import type { Figure, Selection } from "./model";
import { type Scene, SkyPainter } from "./painter";

type Transition = {
  from: Camera; to: Camera; start: number; duration: number;
  fromOrbit: number; toOrbit: number; jump: boolean; pullback: number;
};

type Actions = { pick: (item: Selection) => void; report: (camera: Camera) => void };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export class SkyEngine {
  private scene: Scene;
  private actions: Actions;
  private g: CanvasRenderingContext2D;
  private painter: SkyPainter;
  private controller = new AbortController();
  private observer: ResizeObserver;
  private view: Layout;
  private camera = { ...HOME };
  private move: Transition | null = null;
  private orbit = 0;
  private orbStar: Star | undefined;
  private previousView: Camera | null = null;
  private magnify = 1;
  private orbitAngle = 0;
  private pointers = new Map<number, Point>();
  private origin: Point | null = null;
  private pointer: Point | null = null;
  private hover: Selection = null;
  private dragged = false;
  private velocity = { x: 0, y: 0 };
  private lastMove = 0;
  private lastDraw = 0;
  private lastReport = 0;
  private reportKey = "";
  private frame = 0;
  private dirty = true;

  constructor(private canvas: HTMLCanvasElement, faint: HTMLCanvasElement, private backdrop: HTMLDivElement, private orb: HTMLDivElement,
    scene: Scene, actions: Actions) {
    this.scene = scene;
    this.actions = actions;
    this.view = this.targetLayout();
    this.g = canvas.getContext("2d", { alpha: true })!;
    this.painter = new SkyPainter(faint);
    this.observer = new ResizeObserver(this.resize);
    this.observer.observe(canvas);
    this.resize();
    const opts = { signal: this.controller.signal };
    canvas.addEventListener("pointerdown", this.down, opts);
    canvas.addEventListener("pointermove", this.motion, opts);
    canvas.addEventListener("pointerup", this.up, opts);
    canvas.addEventListener("pointercancel", this.up, opts);
    canvas.addEventListener("pointerleave", this.leave, opts);
    canvas.addEventListener("wheel", this.wheel, { ...opts, passive: false });
    canvas.addEventListener("contextmenu", event => event.preventDefault(), opts);
    document.fonts.ready.then(() => { this.dirty = true; });
    this.frame = requestAnimationFrame(this.draw);
  }
  destroy() {
    this.controller.abort();
    this.observer.disconnect();
    cancelAnimationFrame(this.frame);
  }
  sync(scene: Scene, actions: Actions) {
    const old = this.scene;
    this.actions = actions;
    this.scene = scene;
    if (scene !== old) {
      if (scene.mode !== old.mode || scene.selection !== old.selection) this.leave();
      this.painter.invalidate(scene);
      this.dirty = true;
      if (scene.traveling && typeof scene.selection === "number" && (!old.traveling || old.selection !== scene.selection)) {
        const target = stars.get(scene.selection);
        if (target) this.fly(target);
      } else if (!scene.traveling && this.previousView) {
        const restore = this.previousView;
        this.previousView = null;
        this.go(restore, 1050, 0, true);
      } else if (!this.move && typeof scene.selection === "number" && old.selection !== scene.selection) {
        const star = stars.get(scene.selection);
        if (star) this.keepInView(star);
      }
    }
  }
  private keepInView(star: Star) {
    // Opening the inspector changes the map's center. Only pan when a star
    // would end up outside the viewport or behind its own inspector.
    const panel = this.canvas.closest("main")?.querySelector(".detail-panel")?.getBoundingClientRect();
    const layout = this.targetLayout();
    const { x, y } = new Projection(this.camera, layout).project(star);
    const covered = panel && x > panel.left - 32 && x < panel.right + 32 && y > panel.top - 38 && y < panel.bottom + 32;
    if (covered || x < 32 || y < 45 || x > layout.width - 32 || y > layout.height - 48) {
      this.go({ ra: star.ra, dec: star.dec, zoom: this.camera.zoom }, 530);
    }
  }
  refresh() { this.dirty = true; }
  home() {
    this.previousView = null;
    this.go({ ...HOME }, 880);
  }
  locate(target: Star | Figure) {
    const layout = layoutFor(this.canvas.clientWidth, this.canvas.clientHeight, true);
    const dest = "paths" in target ? fitFigure(target, layout) : { ra: target.ra, dec: target.dec, zoom: 1.36 };
    this.previousView = null;
    this.go(dest, 1050);
  }
  private go(to: Camera, duration: number, toOrbit = 0, jump = false) {
    const angle = Math.hypot(azimuthDelta(this.camera.ra, to.ra), this.camera.dec - to.dec);
    this.velocity = { x: 0, y: 0 };
    this.move = { from: this.camera, to, duration, start: performance.now(), fromOrbit: this.orbit, toOrbit,
      jump, pullback: clamp(angle / 70, 0, 2.1) };
    this.leave();
    this.dirty = true;
  }
  private fly(star: Star) {
    if (this.previousView) {
      this.previousView = { ra: star.ra, dec: star.dec, zoom: 1.28 };
      this.orbit = 0;
    } else {
      this.previousView = { ...this.camera };
    }
    this.orbStar = star;
    this.magnify = 1; this.orbitAngle = 0;
    const { image, filter } = appearance(star);
    this.orb.style.backgroundImage = `url(${image})`;
    this.orb.style.filter = filter;
    this.go({ ra: star.ra, dec: star.dec, zoom: clamp(this.camera.zoom * 6, 6.6, 9) }, 1770, 1, true);
  }
  private targetLayout() {
    return layoutFor(this.canvas.clientWidth || 1, this.canvas.clientHeight || 1, this.scene.selection !== null);
  }
  private resize = () => {
    this.view = this.targetLayout();
    const { width, height } = this.view;
    const ratio = Math.max(1, Math.min(window.devicePixelRatio || 1, 2, 2950 / Math.max(width, height)));
    this.canvas.width = Math.round(width * ratio); this.canvas.height = Math.round(height * ratio);
    this.g.setTransform(this.canvas.width / width, 0, 0, this.canvas.height / height, 0, 0);
    this.painter.invalidate(this.scene);
    this.dirty = true;
  };
  private leave = () => {
    this.hover = null; this.pointer = null;
    this.canvas.style.cursor = this.scene.mode === "explore" ? "grab" : "crosshair";
    this.dirty = true;
  };
  private down = (event: PointerEvent) => {
    if (event.button !== 0) return;
    this.canvas.setPointerCapture(event.pointerId);
    const point = { x: event.clientX, y: event.clientY };
    this.pointers.set(event.pointerId, point);
    this.origin = point;
    this.dragged = this.pointers.size > 1;
    this.velocity = { x: 0, y: 0 };
    this.lastMove = performance.now();
    this.canvas.style.cursor = "grabbing";
  };
  private motion = (event: PointerEvent) => {
    const point = { x: event.clientX, y: event.clientY };
    const prev = this.pointers.get(event.pointerId);
    if (!prev) {
      if (event.pointerType === "touch" || this.scene.traveling || this.move) return;
      this.pointer = point;
      this.hover = this.painter.hit(point, this.scene);
      this.canvas.style.cursor = this.hover ? "pointer" : this.scene.mode === "explore" ? "grab" : "crosshair";
      this.dirty = true;
      return;
    }
    if (!this.dragged && this.origin && distance(this.origin, point) < 4) return;
    this.dragged = true;
    this.pointer = null; this.hover = null;
    const now = performance.now();
    if (this.pointers.size > 1) {
      const other = Array.from(this.pointers.values()).find(p => p !== prev);
      if (other) {
        const ratio = distance(other, point) / Math.max(distance(other, prev), 2);
        this.zoom(clamp(ratio, .74, 1.34), (other.x + point.x) / 2, (other.y + point.y) / 2, true);
        if (!this.scene.traveling) this.pan((point.x - prev.x) * .5, (point.y - prev.y) * .5);
      }
    } else {
      const elapsed = Math.max(8, now - this.lastMove);
      const dx = point.x - prev.x, dy = point.y - prev.y;
      this.pan(dx, dy);
      this.velocity = { x: dx / elapsed, y: dy / elapsed };
    }
    this.lastMove = now;
    this.pointers.set(event.pointerId, point);
  };
  private up = (event: PointerEvent) => {
    if (!this.pointers.has(event.pointerId)) return;
    this.pointers.delete(event.pointerId);
    if (this.pointers.size) return;
    if (performance.now() - this.lastMove > 90 || !this.scene.options.motion) this.velocity = { x: 0, y: 0 };
    if (!this.dragged && event.type !== "pointercancel" && !this.scene.traveling) {
      const hit = this.painter.hit({ x: event.clientX, y: event.clientY }, this.scene, event.pointerType !== "mouse");
      this.actions.pick(hit);
    }
    this.origin = null;
    this.leave();
  };
  private wheel = (event: WheelEvent) => {
    event.preventDefault();
    const speed = event.ctrlKey ? .008 : event.deltaMode ? .04 : .00155;
    this.zoom(Math.exp(-clamp(event.deltaY * speed, -.36, .36)), event.clientX, event.clientY);
  };
  pan(x: number, y: number) {
    this.dirty = true;
    if (this.scene.traveling) {
      this.orbitAngle += (x + y * .5) * .2;
      return;
    }
    if (this.move) { this.move = null; this.orbit = 0; }
    this.camera = new Projection(this.camera, this.view).pan(x, y);
  }
  zoom(factor: number, x = this.view.cx, y = this.view.cy, immediate = false) {
    if (this.scene.traveling) {
      this.magnify = clamp(this.magnify * factor, .5, 1.65);
      this.dirty = true;
      return;
    }
    const base = this.move && !this.move.jump && this.move.duration <= 220 ? this.move.to : this.camera;
    const zoom = clamp(base.zoom * factor, MIN_ZOOM, MAX_ZOOM);
    const at = new Projection(base, this.view).at(x, y);
    const aim = new Projection({ ...base, zoom }, this.view).at(x, y);
    const target = { zoom, ra: wrap(base.ra + azimuthDelta(aim.ra, at.ra)), dec: clamp(base.dec + at.dec - aim.dec, -90, 90) };
    if (immediate) {
      this.camera = target; this.move = null; this.orbit = 0; this.dirty = true;
    } else this.go(target, 205);
  }
  private travel(now: number) {
    const move = this.move;
    if (!move) return 0;
    const { from, to } = move;
    const t = this.scene.options.motion ? clamp((now - move.start) / move.duration, 0, 1) : 1;
    const f = move.duration <= 220 ? 1 - (1 - t) ** 3 : ease(t);
    const zoom = Math.exp(mix(Math.log(from.zoom), Math.log(to.zoom), f)) / (1 + move.pullback * Math.sin(f * Math.PI));
    this.camera = { ra: wrap(from.ra + azimuthDelta(from.ra, to.ra) * f), dec: mix(from.dec, to.dec, f), zoom: Math.max(MIN_ZOOM, zoom) };
    const u = move.toOrbit ? clamp((t - .29) / .71, 0, 1) : clamp(t / .72, 0, 1);
    this.orbit = mix(move.fromOrbit, move.toOrbit, ease(u));
    if (t === 1) { this.camera = to; this.move = null; }
    return move.jump ? t : 0;
  }
  private draw = (now: number) => {
    this.frame = requestAnimationFrame(this.draw);
    const dt = Math.min(76, now - this.lastDraw);
    const moving = !this.pointers.size && Math.hypot(this.velocity.x, this.velocity.y) > .014;
    const target = this.targetLayout();
    const shifting = Math.abs(this.view.cx - target.cx) + Math.abs(this.view.cy - target.cy) > .25;
    const motion = this.scene.options.motion;
    if (!this.dirty && !moving && !this.move && !shifting && (!motion || dt < 39)) return;
    this.lastDraw = now;
    this.dirty = false;
    if (shifting && motion) {
      const spring = 1 - Math.exp(-dt / 84);
      this.view = { ...target, cx: mix(this.view.cx, target.cx, spring), cy: mix(this.view.cy, target.cy, spring), scale: mix(this.view.scale, target.scale, spring) };
    } else this.view = target;
    if (moving) {
      this.pan(this.velocity.x * dt, this.velocity.y * dt);
      this.velocity.x *= Math.exp(-dt / 104); this.velocity.y *= Math.exp(-dt / 104);
    }
    const jumpTime = this.travel(now);
    const view = new Projection(this.camera, this.view);
    this.painter.paint(this.g, view, this.scene, now, this.pointer, this.hover, this.orbit, jumpTime);
    const { width, height } = this.view;
    const { ra, dec, zoom } = this.camera;
    const dx = Math.sin((ra - HOME.ra) * DEG), dy = (dec - HOME.dec) / 90;
    const sway = motion ? Math.sin(now * .00019) : 0;
    const scale = 1.035 + Math.max(Math.abs(dx), Math.abs(dy)) * .21 + Math.max(0, Math.log(zoom)) * .15;
    this.backdrop.style.transform = `translate3d(${dx * width * .098 + 4 * sway}px, ${dy * height * .08 + sway * 2}px, 0) scale(${scale})`;
    if (this.orbit > 0 && this.orbStar) {
      const center = view.project(this.orbStar);
      const size = Math.min(this.view.usableWidth * .97, this.view.usableHeight * .78) * this.magnify;
      const rot = (motion ? now * .00135 : 0) + this.orbitAngle;
      this.orb.style.width = `${size}px`;
      this.orb.style.transform = `translate3d(${center.x - size * .5}px,${center.y - size * .5}px,0) scale(${.03 + this.orbit * .97}) rotate(${rot}deg)`;
      this.orb.style.opacity = String(Math.min(1, this.orbit * 6));
    } else this.orb.style.opacity = "0";
    const key = `${ra}/${dec}/${zoom}/${this.magnify}/${this.orbit}`;
    if (key !== this.reportKey && (!this.move || now - this.lastReport > 60)) {
      this.reportKey = key; this.lastReport = now;
      this.actions.report({ ra, dec, zoom: this.orbit ? zoom * this.magnify : zoom });
    }
  };
}
