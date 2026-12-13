"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Bookmark, ChevronRight, LoaderCircle, Search, Shuffle, X } from "lucide-react";
import { alias, allStars, brightStars, distanceText, figureByCode, figures, label, members, starId, type Star, stars } from "@/sky/catalog";
import { type Figure, toFigure } from "@/sky/model";
import { type Library } from "@/sky/use-library";
import { ConstellationIcon, SkyGlyph, StarArt } from "./graphics";

export type Destination = Star | Figure;
export type Menu = "search" | "saved" | "settings" | "browse" | null;
const clean = (term: string) => term.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[\s'\-]/g, "");
const common: Record<string, string> = {
  UMa: "Big Dipper", UMi: "Little Dipper", Ori: "Orion's Belt The Hunter", Cru: "Southern Cross", Cyg: "Northern Cross",
};

function destinations(value: string, library: Library) {
  const key = clean(value);
  if (!key) return [stars.get(32349)!, figureByCode.get("Ori")!, stars.get(11767)!, figureByCode.get("UMa")!, stars.get(91262)!];
  const found: { place: Destination; score: number }[] = [];
  const match = (place: Destination, ...names: string[]) => {
    const score = Math.min(...names.filter(Boolean).map(candidate => {
      const text = clean(candidate);
      return text === key ? 0 : text.startsWith(key) ? 1 : text.includes(key) ? 2 : 3;
    }));
    if (score < 3) found.push({ place, score });
  };
  for (const figure of [...library.figures, ...figures]) {
    match(figure, figure.name, figure.color ? "" : figure.code, common[figure.code]);
  }
  for (const [id, name] of library.names) {
    const star = stars.get(id);
    if (star) match(star, name, star.name);
  }
  for (const star of brightStars) {
    if (star.name && !library.names.has(star.id)) match(star, star.name);
  }
  if (/^(hip|hr|hyg)?\d+$/.test(key)) {
    const numeric = Number(key.replace(/\D/g, ""));
    const direct = key.startsWith("hr") ? allStars.find(s => s.hr === numeric && s.hr !== 0) : stars.get((key.startsWith("hyg") ? 1000000 : 0) + numeric);
    if (direct) found.unshift({ place: direct, score: -1 });
    let count = 0;
    for (const star of allStars) {
      if (count >= 7) break;
      if (clean(starId(star.id)).startsWith(key) || (star.hr && `hr${star.hr}`.startsWith(key)) || String(star.id).startsWith(key)) {
        found.push({ place: star, score: 2 }); count++;
      }
    }
  } else if (key.length > 2) {
    for (const star of brightStars) if (clean(alias(star)) === key) found.push({ place: star, score: 1 });
    if (key === "alphacentauri") found.push({ place: stars.get(71683)!, score: 0 });
  }
  return Array.from(new Set(found.sort((a, b) => a.score - b.score).map(row => row.place))).filter(Boolean).slice(0, 7);
}

function Place({ place, library, selected, choose }: {
  place: Destination; library: Library; selected?: boolean; choose: (place: Destination) => void;
}) {
  const star = "mag" in place;
  const title = star ? label(place, library.names) : place.name;
  const subtitle = star ? `${figureByCode.get(place.con)?.name} · ${distanceText(place)}` : `${place.color ? "Your constellation" : "Constellation"} · ${members(place).length} stars`;
  return <button className={`place ${selected ? "highlighted" : ""}`} type="button" onClick={() => choose(place)}>
    <span className="place-icon">{star ? <StarArt star={place}/> : <SkyGlyph figure={place}/>}</span>
    <span className="place-info"><strong>{title}</strong><small>{subtitle}</small></span>
    <ChevronRight size={16} aria-hidden="true"/>
  </button>;
}

export function Finder({ open, menu, library, choose, surprise, loaded }: {
  open: boolean; menu: (next: Menu) => void; library: Library; choose: (place: Destination) => void;
  surprise: () => void; loaded: boolean;
}) {
  const [query, setQuery] = useState("");
  const [current, setCurrent] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const results = open ? destinations(query, library) : [];
  useEffect(() => {
    if (open) input.current?.focus({ preventScroll: true });
    else input.current?.blur();
  }, [open]);
  useEffect(() => {
    list.current?.querySelector(".highlighted")?.scrollIntoView({ block: "nearest" });
  }, [current]);

  function start() {
    if (!open) { setQuery(""); setCurrent(0); menu("search"); }
  }
  return <div className={`finder${open ? " open" : ""}`} role="search">
    <button type="button" className="mobile-search round-btn" onClick={start} aria-label="Search sky"><Search size={19}/></button>
    <div className="search-shell glass" onClick={() => input.current?.focus()}>
      <Search className="search-symbol" size={19} strokeWidth={1.85}/>
      <input ref={input} type="text" aria-label="Search stars and constellations" placeholder="Search stars and constellations" autoComplete="off" spellCheck="false"
        value={open ? query : ""} onFocus={start} onChange={event => { setQuery(event.target.value); setCurrent(0); }}
        onKeyDown={event => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setCurrent(index => (index + (event.key === "ArrowDown" ? 1 : -1) + results.length) % Math.max(results.length, 1));
          }
          if (event.key === "Enter" && results[current]) { event.preventDefault(); choose(results[current]); }
        }}/>
      {open ? <button type="button" className="bare-btn" aria-label="Close search" onClick={event => { event.stopPropagation(); menu(null); }}><X size={18}/></button>
        : <kbd aria-hidden="true">/</kbd>}
    </div>
    {open && <section className="search-menu surface pop" aria-label="Search results">
      <div className="section-title">{query ? "Search results" : "Popular destinations"}</div>
      <div ref={list} className="result-list scroll-area">
        {results.map((place, index) => <Place key={"mag" in place ? place.id : place.code} place={place} library={library} choose={choose} selected={current === index}/>)}
        {!results.length && <p className="empty-search">{loaded ? "No match. Try a name, HIP number, or HR number." : "Loading the full catalog…"}</p>}
      </div>
      <div className="search-footer">
        <button type="button" onClick={() => menu("browse")}><ConstellationIcon size={18}/>All constellations</button>
        <button type="button" onClick={surprise}><Shuffle size={16}/>Surprise me</button>
      </div>
    </section>}
  </div>;
}

export function CollectionPanel({ browse, library, choose, close, draw, loaded }: {
  browse: boolean; library: Library; choose: (p: Destination) => void; close: () => void; draw: () => void; loaded: boolean;
}) {
  const [filter, setFilter] = useState("");
  const [tab, setTab] = useState("All");
  const contents = useMemo(() => {
    const places: Destination[] = [];
    if (!browse && !loaded) return places;
    if (browse) {
      for (const f of figures) {
        if (clean([f.name, f.code, common[f.code]].join(" ")).includes(clean(filter))) places.push(f);
      }
    } else {
      for (const item of library.items) {
        const place = item.type === "star" ? stars.get(item.star) : item.type === "pin" ? figureByCode.get(item.code) : toFigure(item);
        if (!place || (tab === "Stars" && "paths" in place) || (tab === "Constellations" && "mag" in place)) continue;
        places.push(place);
      }
    }
    return places;
  }, [library.items, filter, browse, tab, loaded]);
  const waiting = !browse && !library.ready && library.items.length === 0;
  return <aside className="surface menu-panel collection pop" aria-label={browse ? "All constellations" : "My Sky"}>
    <div className="menu-heading"><h2>{browse ? "Constellations" : "My Sky"}</h2>
      <button type="button" className="bare-btn" onClick={close} aria-label="Close panel"><X size={20}/></button>
    </div>
    {browse ? <label className="filter-field"><Search size={17}/><input type="text" aria-label="Filter constellations" placeholder="Find a constellation" value={filter} onChange={e => setFilter(e.target.value)}/></label>
      : <div className="tabs" role="group" aria-label="Filter saved objects">{["All", "Stars", "Constellations"].map(text => <button key={text} type="button" aria-pressed={tab === text} onClick={() => setTab(text)}>{text}</button>)}</div>}
    {waiting ? <div className="empty-state"><LoaderCircle className="spin" size={28}/>Loading your sky…</div> :

      <div className="collection-list scroll-area">
        {contents.map(place => <Place key={"mag" in place ? place.id : place.code} place={place} library={library} choose={choose}/>)}
        {!contents.length && (browse ? <p className="empty-search">No constellations found.</p> :
          <div className="empty-state"><Bookmark size={28}/><h3>{tab === "All" ? "A sky of your own" : `No saved ${tab.toLowerCase()} yet`}</h3>
            <p>{tab === "Stars" ? "Name a star or tap its bookmark to keep it here." : "Bookmark a favorite, name a star, or connect stars to create your own constellation."}</p>
            <button className="secondary-btn" type="button" onClick={tab === "Stars" ? close : draw}>{tab === "Stars" ? "Explore stars" : "Draw a constellation"}<ArrowRight size={16}/></button>
          </div>)}
      </div>}
    {!waiting && contents.length > 0 && <div className="collection-count">{browse ? `${contents.length} of 88 constellations` : "Personal to this browser"}</div>}
  </aside>;
}
