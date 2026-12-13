import { allStars, BIN_RADIUS, brightStars, DEG, figureByCode, figures, skyBins, stars, vector } from "./catalog";
import { clamp, figureCenter, type Point, type Projection } from "./geometry";
import { type Dot, type LabelBox, Labels } from "./labels";
import { palette, reticle, Starlight, tone, warp } from "./light";
import type { Figure, Mode, Options, Selection } from "./model";

export type Scene = {
  selection: Selection;
  mode: Mode;
  options: Options;
  names: Map<number, string>;
  drawings: Figure[];
  draft: number[];
  traveling: boolean;
};

const centers = new Map(figures.map(f => {
  const p = figureCenter(f);
  return [f.code, vector(p.ra, p.dec)];
}));
const endpoints = new Set(figures.flatMap(f => f.paths.flat()));
const TAU = 2 * Math.PI;

function activeFigure(scene: Scene, view: Projection) {
  const id = scene.selection;
  if (typeof id === "string") return id;
  if (typeof id === "number") {
    const star = stars.get(id);
    if (star && view.depth(star) > .91) return star.con;
  }
  let best = .94, code = "";
  for (const [key, v] of centers) {
    const d = view.depth(v);
    if (d > best) { code = key; best = d; }
  }
  return code;
}

function grid(g: CanvasRenderingContext2D, p: Projection) {
  const step = p.center.zoom > 3 ? 1 : p.center.zoom < .48 ? 15 : 5;
  const segments = Math.round(360 / Math.min(step, 2));
  const sweep = (dir: "ra" | "dec", value: number) => {
    let pen = false;
    const n = dir === "ra" ? segments / 2 : segments;
    for (let i = 0; i <= n; i++) {
      const v = dir === "ra" ? vector(value, -90 + 180 * i / n) : vector(360 * i / n, value);
      if (p.depth(v) < -.3) { pen = false; continue; }
      const pt = p.project(v);
      if (pen) g.lineTo(pt.x, pt.y); else g.moveTo(pt.x, pt.y);
      pen = true;
    }
  };
  g.save(); g.strokeStyle = "#9eafe338"; g.lineWidth = .75; g.beginPath();
  for (let i = 0; i < 360; i += step) sweep("ra", i);
  for (let i = step - 90; i < 90; i += step) sweep("dec", i);
  g.stroke(); g.restore();
}

export class SkyPainter {
  private light = new Starlight();
  constructor(private faint: HTMLCanvasElement) {}
  private points = new Map<number, Dot>();
  private foreground: Dot[] = [];
  private labels: LabelBox[] = [];
  private lastKey = "";
  private reserved?: LabelBox[];

  // Read the UI geometry only on a layout/selection change, not on every
  // animation frame. Labels remain fully inside the exposed sky.
  private controls(canvas: HTMLCanvasElement) {
    const elements = canvas.closest("main")?.querySelectorAll(
      ".top-bar, .detail-panel, .mode-anchor, .mode-hint, .coordinates, .nav-tools",
    );
    return Array.from(elements || [], element => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x: x - 10, y: y - 9, w: width + 20, h: height + 18, id: null };
    });
  }
  private special = new Set<number>();

  invalidate(scene: Scene) {
    this.lastKey = "";
    this.reserved = undefined;
    this.special = new Set([
      ...scene.names.keys(), ...scene.draft, ...scene.drawings.flatMap(f => f.paths.flat()),
    ]);
    if (typeof scene.selection === "number") this.special.add(scene.selection);
  }

  hit(point: Point, scene: Scene, touch = false, onLabel = true): Selection {
    const { x, y } = point;
    if (onLabel) {
      for (const box of this.labels) {
        if (typeof box.id === "string" && scene.mode !== "explore") continue;
        if (x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h) return box.id;
      }
    }
    const radius = (scene.mode === "explore" ? 8 : 23) + (touch ? 8 : 0);
    let best = radius, id: number | null = null;
    for (const [key, dot] of this.points) {
      if (Math.abs(x - dot.x) > radius + 18 || Math.abs(y - dot.y) > radius + 18) continue;
      const distance = Math.hypot(x - dot.x, y - dot.y);
      const score = distance - Math.max(0, dot.radius - .6) * (touch ? 3.6 : 2.9);
      if (score < best) { best = score; id = key; }
    }
    return id;
  }

  private project(g: CanvasRenderingContext2D, p: Projection, scene: Scene) {
    const { width, height, cx, cy } = p.layout;
    const { ra, dec, zoom } = p.center;
    const key = [allStars.length, width, height, cx, cy, ra, dec, zoom, g.canvas.width].join(":");
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.foreground = [];
    this.points.clear();
    if (this.faint.width !== g.canvas.width || this.faint.height !== g.canvas.height) {
      this.faint.width = g.canvas.width; this.faint.height = g.canvas.height;
    }
    const bg = this.faint.getContext("2d")!;
    bg.setTransform(g.getTransform());
    bg.clearRect(0, 0, width, height);
    if (scene.options.grid) grid(bg, p);
    const k = (Math.hypot(Math.max(cx, width - cx), Math.max(cy, height - cy)) + 100) ** 2 / (4 * p.length * p.length);
    const minDepth = (1 - k) / (1 + k);
    const cutoff = 10.8 + (zoom < 1 ? 5.5 : 12) * Math.log10(zoom);
    const shift = clamp(.42 * Math.log2(zoom), -.82, 2.6);
    const limit = Math.cos(Math.min(Math.PI, 2 * Math.atan(Math.sqrt(k)) + BIN_RADIUS));
    const highDensity = bg.getTransform().a > 1.25;
    for (const bin of skyBins) {
      if (p.depth(bin) < limit) continue;
      for (const star of bin.rows) {
        if (p.depth(star) < minDepth) continue;
        const important = this.special.has(star.id) || endpoints.has(star.id);
        if (star.mag > cutoff && !important) continue;
        const { x, y } = p.project(star);
        if (x < -74 || x > width + 74 || y < -74 || y > height + 74) continue;
        const seed = (star.id * 317 % 997) / 997;
        const mag = star.mag - shift;
        const radius = mag > 4.5 ? Math.max(.33, 1.07 + .35 * seed - (mag - 4.5) * .15)
          : 1.38 + (4.5 - mag) * .57;
        const color = tone(star);
        const dot: Dot = { x, y, seed, star, radius, tone: color };
        this.points.set(star.id, dot);
        if (mag < 6.1 || important) {
          this.foreground.push(dot);
        } else {
          const size = 1.86 * radius;
          bg.fillStyle = palette[color];
          bg.globalAlpha = clamp(.33 + seed * .46 + (8 - mag) * .07, .17, .96);
          if (highDensity && size >= 1) {
            bg.beginPath(); bg.arc(x, y, radius, 0, TAU); bg.fill();
          } else bg.fillRect(x - size / 2, y - size / 2, size, size);
        }
      }
    }
    bg.globalAlpha = 1;
  }

  private connect(g: CanvasRenderingContext2D, p: Projection, paths: number[][], stroke: string, strength: number, width: number, glow = false) {
    const { width: w, height: h } = p.layout;
    g.save();
    g.globalAlpha *= strength;
    g.strokeStyle = stroke; g.lineWidth = width; g.lineCap = "round"; g.lineJoin = "round";
    if (glow) { g.shadowColor = stroke; g.shadowBlur = 6; }
    g.beginPath();
    for (const path of paths) {
      let last: Point | undefined;
      for (const id of path) {
        const star = stars.get(id);
        if (!star || p.depth(star) < -.55) { last = undefined; continue; }
        const next = this.points.get(id) || p.project(star);
        if (last && Math.max(last.x, next.x) >= 0 && Math.min(last.x, next.x) <= w &&
          Math.max(last.y, next.y) >= 0 && Math.min(last.y, next.y) <= h) {
          g.moveTo(last.x, last.y); g.lineTo(next.x, next.y);
        }
        last = next;
      }
    }
    g.stroke(); g.restore();
  }

  private ring(g: CanvasRenderingContext2D, id: number, color: string, radius: number) {
    const dot = this.points.get(id);
    if (!dot) return;
    g.strokeStyle = color; g.lineWidth = 1.4;
    g.beginPath(); g.arc(dot.x, dot.y, radius, 0, TAU); g.stroke();
  }

  paint(g: CanvasRenderingContext2D, p: Projection, scene: Scene, now: number, pointer: Point | null,
    hover: Selection, flight: number, jumpTime: number) {
    this.project(g, p, scene);
    const time = scene.options.motion ? now : 0;
    const { width, height, mobile } = p.layout;
    const { options, names, selection, mode, draft, drawings } = scene;
    const zoom = p.center.zoom;
    const main = activeFigure(scene, p);
    const target = figureByCode.get(main);
    const core = new Set(target?.paths.flat());
    const custom = new Set([...drawings.flatMap(shape => shape.paths.flat()), ...draft]);
    const selected = typeof selection === "number" ? this.points.get(selection) : null;
    const show = options.lines && flight < 1;
    const drawing = mode === "draw";
    const labels = new Labels(g, p.layout, this.reserved ??= this.controls(g.canvas));
    const densityScale = clamp(Math.sqrt(p.length * DEG / 21), .66, 1);
    if (show) {
      if (target) labels.avoid(p, target.paths);
      for (const shape of drawings) labels.avoid(p, shape.paths);
    }
    if (drawing) labels.avoid(p, [draft]);
    g.clearRect(0, 0, width, height);
    g.save();
    const opacity = String(1 - flight * .4);
    if (this.faint.style.opacity !== opacity) this.faint.style.opacity = opacity;
    g.globalAlpha = 1 - flight;

    if (show) {
      for (const figure of figures) {
        if (figure.code === main) continue;
        if (!figure.paths.some(path => path.some(id => this.points.has(id)))) continue;
        this.connect(g, p, figure.paths, "#a6a9ff", drawing ? .08 : zoom < .7 ? .39 : .19, .86);
      }
      if (target) {
        this.connect(g, p, target.paths, "#8e7eff", drawing ? .2 : .62, 2.25, true);
        this.connect(g, p, target.paths, "#d2ccff", drawing ? .31 : .95, 1.2);
      }
    }
    for (const figure of drawings) {
      if (show || drawing) this.connect(g, p, figure.paths, figure.color!, drawing ? .42 : .96, 1.85, true);
    }
    if (drawing && draft.length) {
      const last = this.points.get(draft[draft.length - 1]);
      this.connect(g, p, [draft], "#c2a7ff", 1, 2.1, true);
      if (pointer && last) {
        const snap = typeof hover === "number" && this.points.get(hover) || pointer;
        g.save(); g.setLineDash([5, 5]); g.lineWidth = 1.3; g.strokeStyle = "#dac9ffcf";
        g.beginPath(); g.moveTo(last.x, last.y); g.lineTo(snap.x, snap.y); g.stroke(); g.restore();
      }
    }

    g.save();
    g.globalCompositeOperation = "lighter";
    for (const dot of this.foreground) {
      const { x, y, star, seed } = dot;
      if (dot === selected && flight > .68) continue;
      const primary = show && core.has(star.id);
      const emphasized = names.has(star.id) || (custom.has(star.id) && (show || drawing));
      const wave = Math.sin(seed * 79 + time * (.0015 + seed * .0018));
      const radius = dot === selected ? 6.25 : primary ? clamp(5.65 - star.mag * .69, 2.7, 5.9)
        : emphasized ? Math.max(3.3, dot.radius) : dot.radius;
      const size = radius * (1 + wave * (primary ? .036 : .078)) * densityScale * (mobile && radius > 3 ? .9 : 1);
      g.globalAlpha = (dot === selected || primary || emphasized ? 1 : .87 + .12 * wave) * (1 - flight * .55);
      this.light.draw(g, x, y, size, dot.tone, size > 2.12);
    }
    g.restore();

    if (flight < .96) {
      if (selected) reticle(g, selected, time, mobile || height < 520);
      if (drawing) {
        for (const id of custom) if (draft.includes(id)) this.ring(g, id, "#b697ff", 8);
        if (draft.length) this.ring(g, draft[draft.length - 1], "#e5dcff", 12);
      }
      if (selected) labels.star(selected, names, "selected", zoom);
      if (options.labels) {
        for (const id of names.keys()) {
          const dot = this.points.get(id);
          if (dot && dot !== selected) labels.star(dot, names, "named", zoom);
        }
        if (show && !drawing) {
          if (target && (zoom > .38 || selection === main)) {
            labels.figure(target, p.project(centers.get(main)!), this.points, true);
          }
          for (const f of drawings) {
            const center = figureCenter(f);
            const v = vector(center.ra, center.dec);
            if (p.depth(v) > .2) labels.figure(f, p.project(v), this.points, f.code === main);
          }
        }
        for (const star of brightStars) {
          if (!star.name || names.has(star.id) || star.id === selection) continue;
          const dot = this.points.get(star.id);
          if (!dot) continue;
          if (core.has(star.id) && zoom >= .52) {
            labels.star(dot, names, "primary", zoom);
          } else if (star.mag < (zoom < .55 ? 1.6 : 3.4) + Math.max(0, Math.log2(zoom)) && (star.id !== 26241 || zoom > 1.5)) {
            labels.star(dot, names, "minor", zoom);
          }
        }
        if (!drawing && show && zoom < .76) {
          for (const figure of figures) {
            const v = centers.get(figure.code)!;
            if (figure.code !== main && p.depth(v) > .5) labels.figure(figure, p.project(v), this.points, false);
          }
        }
      }
      if (typeof hover === "number" && pointer && hover !== selection) {
        const dot = this.points.get(hover);
        if (dot) labels.hover(dot, names, drawing || labels.boxes.some(b => b.id === hover));
      }
    }
    g.restore();
    this.labels = labels.boxes;
    if (jumpTime > 0 && jumpTime < 1 && scene.options.motion) warp(g, width, height, selected || { x: p.layout.cx, y: p.layout.cy }, jumpTime);
  }
}
