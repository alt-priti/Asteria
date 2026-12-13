import { type Coordinates, DEG, members, type Vector } from "./catalog";
import type { Figure } from "./model";

export type Point = { x: number; y: number };
export type Camera = Coordinates & { zoom: number };
export const HOME: Camera = { ra: 84.3, dec: -0.35, zoom: 1 };
export const MIN_ZOOM = 0.21;
export const MAX_ZOOM = 9;
export const TILT = -12;
const c = Math.cos(TILT * DEG), s = Math.sin(TILT * DEG);
export const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const wrap = (a: number) => (a % 360 + 360) % 360;
export const azimuthDelta = (a: number, b: number) => wrap(b - a + 180) - 180;
export const ease = (t: number) => t * t * (3 - 2 * t);

export type Layout = { width: number; height: number; cx: number; cy: number; scale: number; mobile: boolean; usableWidth: number; usableHeight: number };
export function layoutFor(width: number, height: number, panel: boolean): Layout {
  const mobile = width < 760 && height > width * .79;
  const panelSpace = !panel || mobile ? 0 : Math.min(326, Math.max(252, width * .23));
  const usableHeight = mobile ? height - 148 : height;
  const usableWidth = width - panelSpace;
  return {
    width, height, usableHeight, usableWidth, mobile,
    cx: width * .5 - panelSpace * .39,
    cy: mobile ? height * .5 - (panel ? 60 : 18) : height * .492,
    scale: Math.min(usableHeight / 32.6, (width - panelSpace) / (mobile ? 21.8 : 23.2)) / DEG,
  };
}

// Stereographic projection in a local east/north frame. Right ascension
// increases to the left on a sky chart. No seam at 0h and no pole singularity.
export class Projection {
  ca: number;
  sa: number;
  cd: number;
  sd: number;
  length: number;
  constructor(public center: Camera, public layout: Layout) {
    this.ca = Math.cos(center.ra * DEG);
    this.sa = Math.sin(center.ra * DEG);
    this.cd = Math.cos(center.dec * DEG);
    this.sd = Math.sin(center.dec * DEG);
    this.length = layout.scale * center.zoom;
  }
  depth(v: Vector) {
    return this.cd * (this.ca * v.x + this.sa * v.y) + this.sd * v.z;
  }
  project(v: Vector): Point {
    const a = this.ca * v.x + this.sa * v.y;
    const x = this.sa * v.x - this.ca * v.y;
    const y = this.sd * a - this.cd * v.z;
    const scale = 2 * this.length / Math.max(.001, 1 + this.cd * a + this.sd * v.z);
    return { x: this.layout.cx + scale * (c * x - s * y), y: this.layout.cy + scale * (s * x + c * y) };
  }
  at(px: number, py: number): Coordinates {
    const dx = (px - this.layout.cx) / this.length;
    const dy = (py - this.layout.cy) / this.length;
    const k = (dx * dx + dy * dy) * .25;
    const x = (c * dx + s * dy) / (1 + k);
    const y = (-s * dx + c * dy) / (1 + k);
    const z = (1 - k) / (1 + k);
    return {
      ra: wrap(this.center.ra - Math.atan2(x, this.cd * z + this.sd * y) / DEG),
      dec: Math.asin(clamp(this.sd * z - this.cd * y, -1, 1)) / DEG,
    };
  }
  pan(dx: number, dy: number): Camera {
    const east = (dx * c + dy * s) / (this.length * DEG);
    const north = (-dx * s + dy * c) / (this.length * DEG);
    return { zoom: this.center.zoom, ra: wrap(this.center.ra + east / Math.max(.14, this.cd)), dec: clamp(this.center.dec + north, -90, 90) };
  }
}

export function figureCenter(figure: Figure): Coordinates {
  const nodes = members(figure);
  if (!nodes.length) return HOME;
  let x = 0, y = 0, z = 0;
  for (const star of nodes) { x += star.x; y += star.y; z += star.z; }
  return { ra: wrap(Math.atan2(y, x) / DEG), dec: Math.atan2(z, Math.hypot(x, y)) / DEG };
}

export function fitFigure(figure: Figure, layout: Layout): Camera {
  if (figure.code === "Ori") return { ...HOME };
  const nodes = members(figure);
  if (!nodes.length) return { ...HOME };
  let center: Camera = { ...figureCenter(figure), zoom: 1 };
  for (let i = 0; i < 3; i++) {
    const p = new Projection(center, layout);
    const points = nodes.map(v => p.project(v));
    const left = Math.min(...points.map(v => v.x)), right = Math.max(...points.map(v => v.x));
    const top = Math.min(...points.map(v => v.y)), bottom = Math.max(...points.map(v => v.y));
    if (i === 2) {
      const w = Math.max(right - layout.cx, layout.cx - left);
      const h = Math.max(bottom - layout.cy, layout.cy - top);
      return { ...center, zoom: clamp(Math.min(layout.usableWidth * .33 / w, layout.usableHeight * .28 / h), MIN_ZOOM, MAX_ZOOM) };
    }
    center = { ...p.at((left + right) / 2, (top + bottom) / 2), zoom: 1 };
  }
  return center;
}
