"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { itemKey, parseItem, randomKey, type SkyItem, type StarNote, toFigure } from "./model";

let ephemeral: string | undefined;
function getKey() {
  const key = "asteria:access";
  try {
    const cached = localStorage.getItem(key);
    if (cached && /^[a-f0-9]{64}$/.test(cached)) return cached;
    const fresh = randomKey(32);
    localStorage.setItem(key, fresh);
    return fresh;
  } catch {
    // A privacy-restricted webview can still use a private, in-memory sky.
    return ephemeral ??= randomKey(32);
  }
}

function localItems() {
  try {
    const raw = JSON.parse(localStorage.getItem("asteria:items") || "[]");
    return Array.isArray(raw) ? raw.map(parseItem).filter((item): item is SkyItem => !!item) : [];
  } catch { return []; }
}
function saveLocal(items: SkyItem[]) {
  try { localStorage.setItem("asteria:items", JSON.stringify(items)); } catch { /* private mode */ }
}

async function query(method: "GET" | "PUT" | "DELETE", item?: SkyItem) {
  const response = await fetch("/api/sky", {
    method,
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + getKey() },
    body: item ? JSON.stringify(item) : undefined,
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Sky sync failed (${response.status})`);
  return response.json();
}

export function useLibrary() {
  const [items, setItems] = useState<SkyItem[]>(localItems);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "local">("loading");
  const [pending, setPending] = useState(false);
  const writing = useRef(false);
  const mounted = useRef(true);

  const commit = useCallback((update: (current: SkyItem[]) => SkyItem[]) => {
    setItems(current => {
      const next = update(current);
      saveLocal(next);
      return next;
    });
  }, []);

  const reload = useCallback(async () => {
    if (writing.current) return;
    try {
      const data: unknown[] = await query("GET");
      if (!mounted.current) return;
      const server = data.map(parseItem).filter((item): item is SkyItem => !!item);
      const local = localItems();
      const keys = new Set(server.map(itemKey));
      const extra = local.filter(item => !keys.has(itemKey(item)));
      commit(current => {
        const merged = [...server, ...extra.filter(item => !current.some(c => itemKey(c) === itemKey(item)))];
        return merged.length ? merged : current;
      });
      setStatus("ready");
      // Names created while the server was unavailable are pushed up quietly.
      for (const item of extra) await query("PUT", item).catch(() => {});
    } catch {
      if (mounted.current) setStatus("local");
    } finally {
      if (mounted.current) setReady(true);
    }
  }, [commit]);

  useEffect(() => {
    mounted.current = true;
    const request = window.setTimeout(reload, 0);
    window.addEventListener("focus", reload);
    return () => {
      mounted.current = false;
      window.clearTimeout(request);
      window.removeEventListener("focus", reload);
    };
  }, [reload]);

  const store = useCallback(async (item: SkyItem, remove = false) => {
    if (writing.current) return false;
    writing.current = true;
    setPending(true);
    const key = itemKey(item);
    // Save on this device first so a naming action is never lost, even if the
    // database or network is unavailable.
    commit(current => {
      const rest = current.filter(existing => itemKey(existing) !== key);
      return remove ? rest : [item, ...rest];
    });
    let synced = true;
    try {
      const saved = parseItem(await query(remove ? "DELETE" : "PUT", item));
      if (!saved) throw new Error("Invalid update");
      commit(current => {
        const rest = current.filter(existing => itemKey(existing) !== key);
        return remove || !saved ? rest : [saved, ...rest];
      });
      if (mounted.current) setStatus("ready");
    } catch {
      synced = false;
      if (mounted.current) setStatus("local");
    } finally {
      writing.current = false;
      if (mounted.current) setPending(false);
    }
    return synced || !!parseItem(item);
  }, [commit]);

  const data = useMemo(() => {
    const notes = new Map<number, StarNote>();
    const names = new Map<number, string>();
    const pins = new Set<string>();
    for (const item of items) {
      if (item.type === "star") {
        notes.set(item.star, item);
        if (item.name) names.set(item.star, item.name);
      } else if (item.type === "pin") pins.add(item.code);
    }
    const drawings = items.filter(item => item.type === "drawing");
    const figures = drawings.map(toFigure);
    return { notes, names, pins, drawings, figures };
  }, [items]);

  return { ...data, items, store, pending, status, ready, reload };
}
export type Library = ReturnType<typeof useLibrary>;
