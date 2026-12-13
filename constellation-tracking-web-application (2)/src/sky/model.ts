export const HOME_STAR = 24436;
export const PATH_COLORS = ["#b598ff", "#79c4ff", "#59e0cf", "#ffd18a", "#ff91be"];
export const NAME_LIMIT = 36;
export const PATH_LIMIT = 64;

export type Mode = "explore" | "name" | "draw";
export type Selection = number | string | null; // HIP/HYG number, figure code or drawing ID
export type Figure = { name: string; code: string; paths: number[][]; color?: string };
export type StarNote = { type: "star"; star: number; name: string; pinned: boolean };
export type Drawing = { type: "drawing"; id: string; name: string; stars: number[]; color: string };
export type Pin = { type: "pin"; code: string };
export type SkyItem = StarNote | Drawing | Pin;

export const defaultOptions = {
  labels: true,
  lines: true,
  grid: false,
  nebula: true,
  motion: true,
};
export type Options = typeof defaultOptions;

export function itemKey(item: SkyItem) {
  if (item.type === "star") return `s:${item.star}`;
  if (item.type === "pin") return `f:${item.code}`;
  return `d:${item.id}`;
}

export function toFigure(drawing: Drawing): Figure {
  return { code: drawing.id, name: drawing.name, color: drawing.color, paths: [drawing.stars] };
}

export function normalizeName(value: unknown) {
  if (typeof value !== "string") return "";
  return value.normalize("NFC").replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, "").replace(/\s+/g, " ").trim();
}

function isStarID(id: unknown): id is number {
  return typeof id === "number" && Number.isInteger(id) &&
    ((id > 0 && id <= 120404) || (id > 1000000 && id <= 1119630));
}

// Only return known properties. In particular, never trust owner IDs or
// client-provided database keys as part of a mutation.
export function parseItem(input: unknown): SkyItem | null {
  if (!input || typeof input !== "object") return null;
  const obj = input as Record<string, unknown>;
  const name = normalizeName(obj.name);
  if (name.length > NAME_LIMIT) return null;
  if (obj.type === "star" && isStarID(obj.star) && typeof obj.pinned === "boolean" && (name || obj.pinned)) {
    return { type: "star", star: obj.star, pinned: obj.pinned, name };
  }
  if (obj.type === "pin" && typeof obj.code === "string" && /^[a-zA-Z]{3}$/.test(obj.code)) {
    return { type: "pin", code: obj.code };
  }
  if (obj.type === "drawing" && typeof obj.id === "string" && /^[a-f\d]{32}$/.test(obj.id) && name &&
      Array.isArray(obj.stars) && obj.stars.length <= PATH_LIMIT && obj.stars.every(isStarID) &&
      new Set(obj.stars).size > 1 && typeof obj.color === "string" && PATH_COLORS.includes(obj.color)) {
    return { type: "drawing", id: obj.id, stars: obj.stars, name, color: obj.color };
  }
  return null;
}

export function randomKey(bytes = 16) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), x => x.toString(16).padStart(2, "0")).join("");
}
