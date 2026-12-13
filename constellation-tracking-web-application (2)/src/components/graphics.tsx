import type { CSSProperties } from "react";
import { appearance, members, type Star } from "@/sky/catalog";
import { figureCenter, layoutFor, Projection, TILT } from "@/sky/geometry";
import type { Figure } from "@/sky/model";

export function Emblem() {
  return <svg className="emblem" viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="brand-star" x1="14" x2="32" y1="3" y2="44" gradientUnits="userSpaceOnUse">
        <stop stopColor="#f8efff"/><stop offset=".45" stopColor="#c6a7ff"/><stop offset="1" stopColor="#9760ff"/>
      </linearGradient>
      <linearGradient id="brand-orbit" x1="9" x2="38" y1="39" y2="8" gradientUnits="userSpaceOnUse">
        <stop stopColor="#b292ff"/><stop offset=".42" stopColor="#7345f9"/><stop offset="1" stopColor="#d0afff"/>
      </linearGradient>
    </defs>
    <path d="M6 39C-2 30 34 1 42 9C49 16 13 46 6 39Z" stroke="url(#brand-orbit)" strokeWidth="1.85"/>
    <path d="M23.5 2C25.5 17.8 27.5 21 42 23.5C27.6 26 25.5 29 23.5 45C21.3 29 19.5 26 5 23.5C19.5 21 21.3 17.8 23.5 2Z" fill="url(#brand-star)"/>
    <path d="M23.5 14Q24.5 22 31.5 23.5Q24.5 25 23.5 33Q22.5 25 15.5 23.5Q22.5 22 23.5 14Z" fill="#fff"/>
    <circle cx="38.5" cy="9.5" r="3.2" fill="#dbc5ff"/><circle cx="8.5" cy="12.5" r="1.4" fill="#b493ff"/>
  </svg>;
}

export function ConstellationIcon({ size = 20 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m4.5 15.1 3.8-8M10.7 6.7l4.2 4.5m2.3-.4L20 5.6m-6.7 7.9-7.6 3.2"/>
    <circle cx="4" cy="17.4" r="1.9"/><circle cx="9.3" cy="5.3" r="1.9"/><circle cx="15.6" cy="12.7" r="2"/><circle cx="20.5" cy="4" r="1.5"/>
  </svg>;
}

export function SkyCompass() {
  return <svg className="sky-compass" viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <circle cx="32" cy="34" r="24.3" stroke="#dcdbff" strokeOpacity=".3" strokeWidth=".9"/>
    <g transform={`rotate(${TILT} 32 34)`}>
      {Array.from({ length: 48 }, (_, i) => <path key={i} d={`M32 10v${i % 12 === 0 ? 5 : i % 3 ? 1.7 : 3.4}`} transform={`rotate(${i * 7.5} 32 34)`} stroke="white" strokeWidth={i % 3 ? .7 : 1.1} opacity={i % 3 ? .38 : .78}/>)}
      <path d="M32 17 38 37 32 33 26 37Z" fill="#d9ccff"/><path d="M32 17V33L26 37Z" fill="#a679ff"/>
      <path d="M32 51 26 37 32 39 38 37Z" fill="#76689b"/><path d="M32 51V39L38 37Z" fill="#9586c4"/>
      <text x="32" y="7" fill="#faf8ff" textAnchor="middle" fontSize="9" fontWeight="650">N</text>
    </g>
  </svg>;
}

export function StarArt({ star }: { star: Star }) {
  const { image, filter, color } = appearance(star);
  return <span className="star-art" style={{ "--tint": color } as CSSProperties} aria-hidden="true">
    <span className="star-surface" style={{ backgroundImage: `url(${image})`, filter }} />
  </span>;
}

export function SkyGlyph({ figure }: { figure: Figure }) {
  const nodes = members(figure);
  const view = new Projection({ ...figureCenter(figure), zoom: 1 }, layoutFor(500, 500, false));
  const points = nodes.map(s => ({ ...view.project(s), id: s.id }));
  const xs = points.map(pt => pt.x), ys = points.map(pt => pt.y);
  const l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys);
  const scale = Math.min(120 / (r - l || 1), 86 / (b - t || 1));
  const plotted = new Map<number, string>();
  const color = figure.color || "#b8acff";
  const circles = points.map(pt => {
    const x = (pt.x - (l + r) * .5) * scale + 75, y = (pt.y - (t + b) * .5) * scale + 55;
    plotted.set(pt.id, `${x},${y}`);
    return <g key={pt.id}><circle cx={x} cy={y} r="5.4" fill={color} opacity=".27"/><circle cx={x} cy={y} r="2.85" fill="#fff"/></g>;
  });
  return <svg viewBox="0 0 150 110" aria-hidden="true" className="sky-glyph">
    {figure.paths.map((path, i) => <polyline key={i} fill="none" points={path.map(id => plotted.get(id)).filter(Boolean).join(" ")} strokeWidth="1.65" stroke={color} strokeLinejoin="round"/>)}
    {circles}
  </svg>;
}
