import { type Star } from "./catalog";
import { clamp, type Point } from "./geometry";

const TAU = 2 * Math.PI;
const colors = ["#6496ff", "#899fff", "#ecf1ff", "#ffd4aa", "#ff9057", "#bea5ff"];
export const palette = ["#d2dfff", "#b1caff", "#fff", "#ffead5", "#ffd3bb", "#e3d2ff"];

export function tone(star: Star) {
  const type = star.spectrum.charAt(0);
  if (type === "B" || type === "O") return 0;
  if (type === "A") return 1;
  if (type === "M" && star.mag < 4) return 4;
  if ((type === "K" || type === "M") && star.id % 5 !== 0) return 3;
  return star.id % 3 === 0 ? 5 : 2;
}

// Pre-bake a soft bloom and a fine diffraction pattern. At chart scale a
// luminous star is a white core, a tinted halo and a pair of needle-like rays.
function sprite(color: string, glints: boolean) {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 192;
  const g = tile.getContext("2d")!;
  g.translate(96, 96);
  const light = g.createRadialGradient(0, 0, 0, 0, 0, 96);
  light.addColorStop(0, "#ffffff");
  light.addColorStop(.067, "#ffffff");
  light.addColorStop(.105, color + "ee");
  light.addColorStop(.18, color + "8a");
  light.addColorStop(.3, color + "39");
  light.addColorStop(.52, color + "14");
  light.addColorStop(.74, color + "06");
  light.addColorStop(1, color + "00");
  g.fillStyle = light;
  g.fillRect(-96, -96, 192, 192);
  if (glints) {
    g.globalCompositeOperation = "lighter";
    for (let j = 0; j < 8; j++) {
      const length = j % 2 ? 40 : j % 4 ? 86 : 96;
      const ray = g.createLinearGradient(0, 0, length, 0);
      ray.addColorStop(0, "white"); ray.addColorStop(.18, "#ffffffcc");
      ray.addColorStop(.56, color + "7a"); ray.addColorStop(1, color + "00");
      g.fillStyle = ray;
      g.globalAlpha = j % 2 ? .5 : .96;
      g.beginPath();
      g.moveTo(0, -5); g.quadraticCurveTo(11, -1.3, length, 0);
      g.quadraticCurveTo(11, 1.3, 0, 5); g.fill();
      g.rotate(Math.PI / 4);
    }
  }
  return tile;
}

export class Starlight {
  private glow = colors.map(c => sprite(c, false));
  private rays = colors.map(c => sprite(c, true));
  draw(g: CanvasRenderingContext2D, x: number, y: number, radius: number, color: number, bright: boolean) {
    const size = radius * (bright ? 9.5 : 6.5);
    const light = bright ? this.rays[color] : this.glow[color];
    g.drawImage(light, x - size, y - size, size * 2, size * 2);
    if (radius > 1.15) {
      g.fillStyle = "#fff";
      g.beginPath(); g.arc(x, y, radius * .91, 0, TAU); g.fill();
    }
  }
}

export function reticle(g: CanvasRenderingContext2D, at: Point, time: number, small = false) {
  const r = (small ? 16.5 : 22) + Math.sin(time * .0018) * .8;
  g.save();
  g.translate(at.x, at.y);
  g.strokeStyle = "#bcafff";
  g.lineWidth = 1.25;
  g.shadowColor = "#916dff"; g.shadowBlur = 5;
  g.beginPath();
  for (let k = 0; k < 4; k++) {
    const angle = k * Math.PI / 2;
    g.moveTo(Math.cos(angle + .11) * r, Math.sin(angle + .11) * r);
    g.arc(0, 0, r, angle + .11, angle + Math.PI / 2 - .11);
    g.moveTo((r + 3.5) * Math.cos(angle), (r + 3.5) * Math.sin(angle));
    g.lineTo((r + 9) * Math.cos(angle), (r + 9) * Math.sin(angle));
  }
  g.stroke();
  g.shadowBlur = 0;
  g.strokeStyle = "#b5aaff55"; g.lineWidth = .75;
  g.beginPath(); g.arc(0, 0, r + 5, 0, TAU); g.stroke();
  g.restore();
}

export function warp(g: CanvasRenderingContext2D, width: number, height: number, point: Point, time: number) {
  const intensity = Math.sin(Math.PI * clamp(time, 0, 1)) ** 1.5;
  if (intensity < .02) return;
  const radius = Math.max(width, height);
  g.save();
  g.translate(point.x, point.y);
  g.globalCompositeOperation = "lighter";
  for (let i = 0; i < 480; i++) {
    const theta = i * 2.399963;
    const d = ((i * .71209 + time * 1.52) % 1) ** 2.6 * radius;
    const extend = intensity * (i % 9 * .033 + .1);
    const x = d * Math.cos(theta), y = d * Math.sin(theta);
    g.lineWidth = i % 5 * .33 + .25;
    g.strokeStyle = palette[i % 6];
    g.globalAlpha = intensity * Math.min(.68, 3.5 * d / radius) * (i % 10 * .077 + .15);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x * (1 + extend), y * (1 + extend)); g.stroke();
  }
  g.restore();
}
