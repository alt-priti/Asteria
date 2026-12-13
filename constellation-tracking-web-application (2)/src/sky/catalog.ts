import chart from "./chart.json";
import type { Figure } from "./model";

export type Vector = { x: number; y: number; z: number };
export type Coordinates = { ra: number; dec: number };
export type Star = Coordinates & Vector & {
  id: number;
  name: string;
  mag: number;
  distance: number;
  con: string;
  spectrum: string;
  hr: number;
};

export const DEG = Math.PI / 180;
export const TOTAL_STARS = chart.count;
export const figures: Figure[] = chart.figures;
export const figureByCode = new Map(figures.map(figure => [figure.code, figure]));
const properNames: Record<number, string> = chart.names;
const designations: Record<number, string> = chart.aliases;

export function vector(ra: number, dec: number): Vector {
  const cd = Math.cos(dec * DEG);
  return { x: cd * Math.cos(ra * DEG), y: cd * Math.sin(ra * DEG), z: Math.sin(dec * DEG) };
}

function makeStar(id: number, ra: number, dec: number, distance: number, mag: number, con: number, spectrum: number, hr: number): Star {
  const { x, y, z } = vector(ra, dec);
  return { id, x, y, z, ra, dec, distance, mag: mag * .01, name: properNames[id] || "",
    con: figures[con].code, spectrum: chart.spectra[spectrum], hr };
}

export const brightStars = chart.bright.map(row => makeStar(row[0], row[1], row[2], row[3], row[4], row[5], row[6], row[7]))
  .sort((a, b) => a.mag - b.mag);
export const stars = new Map<number, Star>(brightStars.map(star => [star.id, star]));
export const allStars = brightStars.slice();
// Six-degree bins bound the equatorial sphere. A projection can reject an
// entire bin by its center plus the half-diagonal, even across the 0h seam.
const STEP = 6;
const COLUMNS = 360 / STEP;
export const BIN_RADIUS = STEP * DEG / Math.SQRT2;
export const skyBins = Array.from({ length: COLUMNS * 180 / STEP }, (_, index) => {
  const ra = (index % COLUMNS + .5) * STEP;
  const dec = (Math.floor(index / COLUMNS) + .5) * STEP - 90;
  return { ...vector(ra, dec), rows: [] as Star[] };
});
function indexStar(star: Star) {
  const column = Math.floor(star.ra / STEP) % COLUMNS;
  const row = Math.min(Math.floor((star.dec + 90) / STEP), 180 / STEP - 1);
  skyBins[row * COLUMNS + column].rows.push(star);
}
brightStars.forEach(indexStar);
let loading: Promise<void> | undefined;

// The small, immediately available chart includes all named stars and every
// line endpoint. Pack the rest in fixed-width records (see scripts/catalog.py).
export function loadFaintStars() {
  if (stars.size === TOTAL_STARS) return Promise.resolve();
  if (loading) return loading;
  loading = fetch("/catalog.bin").then(async response => {
    if (!response.ok) throw new Error("Could not fetch stars");
    const data = new DataView(await response.arrayBuffer());
    if (data.byteLength !== (TOTAL_STARS - brightStars.length) * 24) throw new Error("Incomplete catalog");
    for (let i = 0; i < data.byteLength; i += 24) {
      const star = makeStar(data.getUint32(i, true), data.getFloat32(i + 4, true), data.getFloat32(i + 8, true),
        data.getFloat32(i + 12, true), data.getInt16(i + 16, true), data.getUint8(i + 18),
        data.getUint16(i + 20, true), data.getUint16(i + 22, true));
      stars.set(star.id, star);
      allStars.push(star);
      indexStar(star);
    }
  }).catch(error => { loading = undefined; throw error; });
  return loading;
}

export function starId(id: number) {
  return id > 1000000 ? `HYG ${id - 1000000}` : `HIP ${id}`;
}
export function label(star: Star, names?: Map<number, string>) {
  return names?.get(star.id) || star.name || starId(star.id);
}
export function alias(star: Star) {
  return designations[star.id] || "";
}
export function distanceText(star: Star) {
  if (!star.distance) return "Unknown";
  const places = star.distance < 100 ? 1 : 0;
  return `${star.distance.toLocaleString("en-US", { maximumFractionDigits: places })} ly`;
}

export function spectralType(star: Star) {
  if (star.id === 24608) return "G"; // the Capella system's two bright yellow giants
  return star.spectrum.trim().replace(/^(sd|d|g)/, "").charAt(0).toUpperCase();
}

export function starColor(star: Star) {
  switch (spectralType(star)) {
    case "O": case "B": return "#82beff";
    case "A": return "#c3dbff";
    case "F": return "#fff4d4";
    case "G": return "#ffdc91";
    case "K": return "#ffad71";
    case "M": case "C": case "S": return "#ff896d";
    default: return "#e0d5ff";
  }
}

export function starKind(star: Star) {
  if (star.id === 24608) return "Yellow giant";
  const type = spectralType(star);
  if (type === "D") return "White dwarf";
  const colors: Record<string, string> = { O: "Blue", B: "Blue", A: "White", F: "Yellow-white", G: "Yellow", K: "Orange", M: "Red", C: "Carbon", S: "Red", W: "Wolf–Rayet" };
  const color = colors[type];
  if (!color) return "Catalog star";
  const spectrum = star.spectrum.replace(/:.*/, "") || "";
  const kind = /I[ab]/.test(star.spectrum) ? "supergiant" : /II/.test(spectrum) ? "giant"
    : /IV/.test(spectrum) ? "subgiant" : /^[KGM]/.test(type) && /V/.test(spectrum) ? "dwarf" : "star";
  return `${color} ${kind}`;
}

type Appearance = { image: string; filter: string; color: string };
export function appearance(star: Star): Appearance {
  const type = spectralType(star);
  const warm = ["G", "K", "M", "C", "S", "F"].includes(type);
  const filters: Record<string, string> = {
    G: "hue-rotate(21deg) saturate(.89) brightness(1.25)",
    F: "hue-rotate(24deg) saturate(.36) brightness(1.42)",
    M: "hue-rotate(-9deg)", K: "brightness(1.1)",
    A: "saturate(.52) brightness(1.14)", O: "hue-rotate(12deg)", D: "saturate(.24)",
  };
  return { image: warm ? "/images/betelgeuse.jpg" : "/images/rigel.jpg", filter: filters[type] || "none", color: starColor(star) };
}

const pad = (n: number) => String(n).padStart(2, "0");
export function formatCoordinates(ra: number, dec: number) {
  const seconds = Math.round(((ra + 360) % 360) * 240) % 86400;
  const arc = Math.round(Math.abs(dec) * 3600);
  return {
    ra: `${pad(Math.floor(seconds / 3600))}h ${pad(Math.floor(seconds / 60) % 60)}m ${pad(seconds % 60)}s`,
    dec: `${dec < 0 ? "−" : "+"}${pad(Math.floor(arc / 3600))}° ${pad(Math.floor(arc / 60) % 60)}′ ${pad(arc % 60)}″`,
  };
}

export function members(figure: Figure): Star[] {
  return Array.from(new Set(figure.paths.flat())).map(id => stars.get(id)).filter((s): s is Star => !!s);
}
