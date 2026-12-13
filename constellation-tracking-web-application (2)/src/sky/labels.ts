import { DEG, label, type Star, stars } from "./catalog";
import type { Figure, Selection } from "./model";
import { clamp, mix, type Point, type Layout, type Projection } from "./geometry";

export type LabelBox = { x: number; y: number; w: number; h: number; id: Selection };
export type Dot = Point & { star: Star; radius: number; tone: number; seed: number };

const font = '"DM Sans Variable", system-ui, sans-serif';
const left = new Set([27989, 27366, 26727, 31681, 26241]);
const belt = new Set([25930, 26311, 26727]);

// A separating-axis check between a text rectangle and a constellation edge.
function crosses(box: LabelBox, a: Point, b: Point) {
  if (Math.min(a.x, b.x) > box.x + box.w || Math.max(a.x, b.x) < box.x ||
    Math.min(a.y, b.y) > box.y + box.h || Math.max(a.y, b.y) < box.y) return false;
  const dx = b.x - a.x, dy = b.y - a.y;
  const d = (box.x + box.w / 2 - a.x) * dy - (box.y + box.h / 2 - a.y) * dx;
  return Math.abs(2 * d) < box.w * Math.abs(dy) + box.h * Math.abs(dx);
}

export class Labels {
  boxes: LabelBox[] = [];
  private edges: [Point, Point][] = [];
  private degrees = 24;
  constructor(private g: CanvasRenderingContext2D, private layout: Layout, private reserved: LabelBox[] = []) {}

  avoid(p: Projection, paths: number[][]) {
    this.degrees = p.length * DEG;
    for (const path of paths) {
      let previous: Point | undefined;
      for (const id of path) {
        const star = stars.get(id);
        if (!star || p.depth(star) < -.55) { previous = undefined; continue; }
        const point = p.project(star);
        if (previous) this.edges.push([previous, point]);
        previous = point;
      }
    }
  }

  private overlaps(box: LabelBox) {
    const { width, height } = this.layout;
    if (box.x < 5 || box.y < 12 || box.x + box.w > width - 5 || box.y + box.h > height - 9) return true;
    const intersects = (a: LabelBox) => a.x + a.w > box.x && a.x < box.x + box.w && a.y + a.h > box.y && a.y < box.y + box.h;
    return this.boxes.some(intersects) || this.reserved.some(intersects) || this.edges.some(([a, b]) => crosses(box, a, b));
  }

  private write(id: Selection, text: string, x: number, y: number, color: string, anchor: CanvasTextAlign) {
    const g = this.g;
    const w = g.measureText(text).width;
    const start = anchor === "left" ? x : anchor === "right" ? x - w : x - w / 2;
    const box = { x: start - 5, y: y - 11, w: w + 10, h: 22, id };
    if (this.overlaps(box)) return false;
    this.boxes.push(box);
    g.fillStyle = color;
    g.textAlign = anchor; g.textBaseline = "middle";
    g.shadowColor = "#030416"; g.shadowBlur = 5; g.shadowOffsetY = 1;
    g.strokeStyle = "rgba(2, 5, 19, .5)"; g.lineJoin = "round"; g.lineWidth = 2;
    g.strokeText(text, x, y); g.fillText(text, x, y);
    g.shadowBlur = 0; g.shadowOffsetY = 0;
    return true;
  }

  star(dot: Dot, names: Map<number, string>, kind: "selected" | "primary" | "named" | "minor", zoom: number) {
    const { x, y, star } = dot;
    const selected = kind === "selected";
    const minor = kind === "minor";
    const compact = this.layout.mobile || this.layout.height < 520;
    if (!selected && !names.has(star.id) && belt.has(star.id) && zoom < 1.6) return;
    if (!selected && star.id === 26207 && zoom < .86) return;
    if (x <= 0 || y <= 0 || x >= this.layout.width || y >= this.layout.height) return;
    if (this.reserved.some(a => x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h)) return;
    const color = selected ? "#ffffff" : kind === "named" ? "#e2caff" : minor ? "#c1c9e1" : "#ebeeff";
    const name = label(star, names);
    const text = name.length > 22 ? name.slice(0, 21) + "…" : name;
    const offset = selected ? (compact ? 34 : 44) : minor ? 13 : (compact ? 15 : 21);
    const size = (selected ? 17 : minor ? 13 : 15) - (compact ? 2 : 0);
    this.g.font = `${selected ? 600 : minor ? 440 : 500} ${size}px ${font}`;
    if (star.id === 26207 && this.write(star.id, text, x, y - offset - 7, color, "center")) return;
    const sign = left.has(star.id) ? -1 : 1;
    if (this.write(star.id, text, x + sign * offset, y, color, sign > 0 ? "left" : "right")) return;
    if (!minor) {
      const upperY = y - offset - 9, lowerY = y + offset + 9;
      if (this.write(star.id, text, x, lowerY, color, "center")) return;
      if (this.write(star.id, text, x, upperY, color, "center")) return;
      if (this.write(star.id, text, x - sign * offset, y, color, sign > 0 ? "right" : "left")) return;
      for (const delta of [1, -1]) {
        const align = delta > 0 ? "left" : "right";
        if (this.write(star.id, text, x + delta * 7, upperY, color, align)) return;
        if (this.write(star.id, text, x + delta * 7, lowerY, color, align)) return;
      }
    }
  }

  figure(figure: Figure, center: Point, nodes: Map<number, Dot>, active: boolean) {
    let { x, y } = center;
    const g = this.g;
    const compact = this.layout.mobile || this.layout.height < 520;
    const size = active ? compact ? 13 : 15 : 12;
    if (figure.code === "Ori") {
      const a = nodes.get(27989), b = nodes.get(25336), mid = nodes.get(26311);
      if (a && b && mid) {
        x = mix((a.x + b.x) / 2, mid.x, .44);
        y = mix((a.y + b.y) / 2, mid.y, .44);
      }
    }
    const text = figure.name.toUpperCase();
    const spacing = active && !compact ? 5.1 : 3.4;
    g.font = `550 ${size}px ${font}`;
    g.letterSpacing = `${clamp(this.degrees / 20, .45, 1) * spacing}px`;
    const color = figure.color || (active ? "#d0c7ff" : "#a29ec0");
    const half = g.measureText(text).width * .5;
    const offsets = figure.color ? [-34, 34, -66, 66, 0, -100, 100] : [0, -24, 26, -48, 48, -76, 76, -104, 104];
    const ids = figure.paths.flat();
    for (const offset of offsets) {
      let covered = false;
      for (const id of ids) {
        const dot = nodes.get(id);
        if (dot && Math.abs(dot.x - x) < half + 10 && Math.abs(dot.y - y - offset) < 18) { covered = true; break; }
      }
      if (!covered && this.write(figure.code, text, x, y + offset, color, "center")) break;
    }
    g.letterSpacing = "0px";
  }

  hover(dot: Dot, names: Map<number, string>, named: boolean) {
    const { x, y, star } = dot;
    const g = this.g;
    g.beginPath(); g.arc(x, y, Math.max(11, dot.radius * 2.9), 0, Math.PI * 2);
    g.strokeStyle = "#e5dcff"; g.lineWidth = 1; g.stroke();
    if (named) return;
    const text = label(star, names);
    g.font = `500 13px ${font}`;
    const w = g.measureText(text).width + 22;
    const px = Math.max(6, Math.min(this.layout.width - w - 6, x - w * .5));
    const py = y < 120 ? y + 22 : y - 51;
    g.fillStyle = "rgba(8,10,32,.92)"; g.strokeStyle = "rgba(194,185,244,.42)";
    g.beginPath(); g.roundRect(px, py, w, 30, 10); g.fill(); g.stroke();
    g.fillStyle = "#f7f6ff"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(text, px + w * .5, py + 15);
  }
}
