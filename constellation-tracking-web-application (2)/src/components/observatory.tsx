"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CircleAlert, Sparkles } from "lucide-react";
import { Soundscape } from "@/sky/audio";
import { brightStars, figureByCode, loadFaintStars, type Star, stars } from "@/sky/catalog";
import { SkyEngine } from "@/sky/engine";
import type { Camera } from "@/sky/geometry";
import { defaultOptions, type Drawing, HOME_STAR, type Mode, type Options, PATH_LIMIT, type Selection, type StarNote, toFigure } from "@/sky/model";
import type { Scene } from "@/sky/painter";
import { useLibrary } from "@/sky/use-library";
import { CollectionPanel, type Destination, type Menu } from "./catalog-browser";
import { Header, NavigationTools, QuietModeButton, type Readout, SettingsPanel, Toolbar } from "./controls";
import { FigureDetails, StarDetails } from "./details";
import { Editor, type Modal } from "./dialogs";

const named = brightStars.filter(s => s.name && s.mag < 4);
const emptyDrawing = { path: [] as number[], undone: [] as number[] };
const nothing: number[] = [];

function readPreferences(): Options {
  const prefs = { ...defaultOptions, motion: !window.matchMedia("(prefers-reduced-motion: reduce)").matches };
  try {
    const saved = JSON.parse(localStorage.getItem("asteria:settings") || "{}");
    for (const key of Object.keys(prefs) as (keyof Options)[]) {
      if (typeof saved[key] === "boolean") prefs[key] = saved[key];
    }
  } catch { /* Use defaults when storage is unavailable. */ }
  return prefs;
}

export default function Observatory({ initialStar, onExit }: { initialStar?: number; onExit?: () => void } = {}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const faint = useRef<HTMLCanvasElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const orb = useRef<HTMLDivElement>(null);
  const engine = useRef<SkyEngine | null>(null);
  const readout = useRef<Readout>(null);
  const toastTimer = useRef<number>(0);
  const [audio] = useState(() => new Soundscape());
  const [sound, setSound] = useState(false);
  const [options, setOptions] = useState(defaultOptions);
  const [mode, setMode] = useState<Mode>("explore");
  const [selection, setSelection] = useState<Selection>(initialStar ?? HOME_STAR);
  const [traveling, setTraveling] = useState(false);
  const focused = useRef(false);
  const [menu, setMenu] = useState<Menu>(null);
  const [modal, setModal] = useState<Modal | null>(null);
  const [sketch, setSketch] = useState(emptyDrawing);
  const [loaded, setLoaded] = useState(false);
  const [full, setFull] = useState(false);
  const [quiet, setQuiet] = useState(false);
  const [toast, setToast] = useState<{ text: string; error: boolean } | null>(null);
  const library = useLibrary();
  const { names, figures } = library;
  const activeStar = typeof selection === "number" ? stars.get(selection) : undefined;
  const activeFigure = typeof selection === "string" ? figureByCode.get(selection) || figures.find(f => f.code === selection) : undefined;
  const activeDrawing = library.drawings.find(d => d.id === selection);
  const count = new Set(sketch.path).size;
  const scene = useMemo<Scene>(() => ({
    mode, selection, options, names, drawings: figures, draft: mode === "draw" ? sketch.path : nothing, traveling,
  }), [mode, selection, options, names, figures, sketch.path, traveling]);

  const notify = useCallback((text: string, error = false) => {
    clearTimeout(toastTimer.current);
    setToast({ text, error });
    toastTimer.current = window.setTimeout(() => setToast(null), error ? 4200 : 2350);
  }, []);

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        await loadFaintStars();
        if (mounted) { setLoaded(true); engine.current?.refresh(); }
      } catch {
        if (mounted) notify("Only the bright stars loaded. Refresh to try again.", true);
      }
    }
    queueMicrotask(() => { if (mounted) setOptions(readPreferences()); });
    void load();
    const sync = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    return () => {
      mounted = false;
      document.removeEventListener("fullscreenchange", sync);
      clearTimeout(toastTimer.current);
      audio.destroy();
    };
  }, [audio, notify]);

  function toggleOption(id: keyof Options) {
    const next = { ...options, [id]: !options[id] };
    setOptions(next);
    try { localStorage.setItem("asteria:settings", JSON.stringify(next)); } catch { /* session only */ }
  }
  async function play() {
    try { setSound(await audio.toggle()); }
    catch { notify("Audio is unavailable in this browser.", true); }
  }
  async function toggleFull() {
    if (document.fullscreenElement) { await document.exitFullscreen(); return; }
    if (document.fullscreenEnabled) {
      try { await document.documentElement.requestFullscreen(); return; } catch { /* use distraction-free view inside restricted iframes */ }
    }
    setMenu(null); setSelection(null); setTraveling(false); setMode("explore"); setQuiet(true);
  }
  function home() {
    setMenu(null); setMode("explore"); setSelection(HOME_STAR); setTraveling(false); setQuiet(false);
    engine.current?.home();
  }
  function changeMode(next: Mode) {
    if (next === "explore" && mode === "explore") {
      setMenu(menu === "browse" ? null : "browse");
      return;
    }
    setMode(mode === next ? "explore" : next);
    setMenu(null); setSelection(null); setTraveling(false); setQuiet(false);
  }
  function cancelMode() {
    setMode("explore"); setSketch(emptyDrawing);
  }
  function undo() {
    setSketch(current => {
      if (!current.path.length) return current;
      return { path: current.path.slice(0, -1), undone: [...current.undone, current.path[current.path.length - 1]] };
    });
  }
  function redo() {
    setSketch(current => {
      if (!current.undone.length) return current;
      return { path: [...current.path, current.undone[current.undone.length - 1]], undone: current.undone.slice(0, -1) };
    });
  }
  function choose(place: Destination) {
    const isStar = "mag" in place;
    setMenu(null); setTraveling(false); setMode("explore"); setQuiet(false);
    setSelection(isStar ? place.id : place.code);
    if (!isStar && !options.lines) toggleOption("lines");
    engine.current?.locate(place);
    audio.play(isStar ? place.id : place.name.length);
  }
  function visit(direction: number, closeUp = true) {
    const current = named.findIndex(s => s.id === selection);
    const offset = direction || 1 + Math.floor(Math.random() * (named.length - 1));
    const next = named[(current + offset + named.length) % named.length];
    if (!closeUp) { choose(next); return; }
    setMenu(null); setTraveling(true); setSelection(next.id);
    audio.play(next.id, true);
  }
  function fly(star: Star) {
    setTraveling(!traveling);
    audio.play(star.id, !traveling);
  }
  function closeDetails() {
    setTraveling(false); setSelection(null);
  }
  function pick(id: Selection) {
    if (quiet) { setQuiet(false); if (!id) return; }
    if (!id) {
      if (mode === "explore") closeDetails();
      else notify("Choose one of the glowing star points.");
      return;
    }
    if (typeof id === "string") {
      const figure = figureByCode.get(id) || figures.find(f => f.code === id);
      if (figure) choose(figure);
      return;
    }
    const star = stars.get(id);
    if (!star) return;
    audio.play(id);
    if (mode === "draw") {
      if (sketch.path.length >= PATH_LIMIT) { notify(`Save this drawing before adding more than ${PATH_LIMIT} points.`); return; }
      if (sketch.path[sketch.path.length - 1] === id) return;
      setSketch(current => ({ path: [...current.path, id], undone: [] }));
    } else if (mode === "name") setModal({ kind: "name", star });
    else setSelection(id);
  }

  // The engine owns high-frequency motion. Only intentional picks and camera
  // readouts cross back into React; a twinkle must not rerender the app.
  useLayoutEffect(() => {
    const actions = { pick, report: (camera: Camera) => readout.current?.update(camera) };
    if (!engine.current) {
      engine.current = new SkyEngine(canvas.current!, faint.current!, backdrop.current!, orb.current!, scene, actions);
      if (initialStar) {
        const star = stars.get(initialStar);
        if (star) { focused.current = true; window.setTimeout(() => engine.current?.locate(star), 120); }
      }
    } else engine.current.sync(scene, actions);
  });
  useLayoutEffect(() => () => { engine.current?.destroy(); engine.current = null; }, []);

  async function bookmark() {
    let adding = false, ok = false;
    if (activeStar) {
      const note = library.notes.get(activeStar.id);
      adding = !note?.pinned;
      ok = !adding && note && !note.name ? await library.store(note, true)
        : await library.store({ type: "star", star: activeStar.id, name: note?.name || "", pinned: adding });
    } else if (activeFigure) {
      adding = !library.pins.has(activeFigure.code);
      ok = await library.store({ type: "pin", code: activeFigure.code }, !adding);
    }
    if (ok) notify(adding ? "Saved to My Sky" : "Bookmark removed");
    else notify("Couldn’t update your bookmarks. Try again.", true);
  }
  async function commit(item: StarNote | Drawing, remove: boolean) {
    const ok = remove && item.type === "star" && item.pinned ? await library.store({ ...item, name: "" }) : await library.store(item, remove);
    if (!ok) return false;
    setModal(null); setMode("explore");
    if (item.type === "star") {
      setSelection(item.star);
      if (mode === "name") {
        const star = stars.get(item.star);
        if (star) engine.current?.locate(star);
      }
      notify(remove ? "Personal name removed" : "Star name saved to My Sky");
    } else {
      setSelection(remove ? null : item.id);
      if (!remove) {
        if (!options.lines) toggleOption("lines");
        if (mode === "draw") {
          setSketch(emptyDrawing);
          engine.current?.locate(toFigure(item));
        }
      }
      notify(remove ? "Constellation deleted" : "Constellation saved to My Sky");
    }
    return true;
  }
  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      if (modal || event.defaultPrevented) return;
      const key = event.key.toLowerCase();
      if (key === "escape") {
        if (menu) setMenu(null);
        else if (quiet) setQuiet(false);
        else if (mode !== "explore") cancelMode();
        else if (traveling) setTraveling(false);
        else closeDetails();
        return;
      }
      if (event.target instanceof HTMLInputElement || event.altKey) return;
      if (event.ctrlKey || event.metaKey) {
        if (mode === "draw" && key === "z") { event.preventDefault(); if (event.shiftKey) redo(); else undo(); }
        return;
      }
      if (key === "/") { event.preventDefault(); setQuiet(false); setMenu("search"); return; }
      if (menu) return;
      switch (key) {
        case "?": setModal({ kind: "help" }); break;
        case "d": changeMode("draw"); break;
        case "n": changeMode("name"); break;
        case "h": home(); break;
        case "=": case "+": engine.current?.zoom(1.34); break;
        case "-": engine.current?.zoom(1 / 1.34); break;
        case "arrowleft": engine.current?.pan(52, 0); break;
        case "arrowright": engine.current?.pan(-52, 0); break;
        case "arrowup": engine.current?.pan(0, 52); break;
        case "arrowdown": engine.current?.pan(0, -52); break;
        case "backspace": if (mode === "draw") undo(); break;
        case "enter":
          if (event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement) return;
          if (mode === "draw" && count >= 2) setModal({ kind: "draw" });
          break;
        default: return;
      }
      event.preventDefault();
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  });

  const hideDetails = quiet || (menu !== null && menu !== "search");
  return <main className={`observatory ${!options.motion ? "no-motion" : ""} ${mode} ${activeStar || activeFigure ? "with-detail" : ""}`}>
    <h1 className="sr-only">Asteria interactive constellation map</h1>
    <div className="universe">
      <div ref={backdrop} className={`nebula${options.nebula ? "" : " hidden-haze"}`} />
      <canvas ref={faint} className="star-field pointer-events-none" aria-hidden="true"/>
      <canvas ref={canvas} className="star-field" tabIndex={0} aria-label="Interactive sky map. Drag to move, scroll or pinch to zoom, and select a star. Press slash to search and question mark for help."/>
      <div ref={orb} className="flight-star"/>
    </div>
    {!hideDetails && activeStar && <StarDetails key={activeStar.id} star={activeStar} travel={traveling} close={closeDetails} bookmark={bookmark} library={library}
      fly={() => fly(activeStar)} choose={choose} rename={() => setModal({ kind: "name", star: activeStar })}/>}
    {!hideDetails && activeFigure && <FigureDetails key={activeFigure.code} figure={activeFigure} drawing={activeDrawing}
      library={library} close={closeDetails} bookmark={bookmark} choose={choose}
      edit={() => setModal({ kind: "draw", saved: activeDrawing })} remove={() => activeDrawing && setModal({ kind: "delete", saved: activeDrawing })}/>}
    <div className="sky-interface" hidden={quiet}>
      <NavigationTools ref={readout} zoom={factor => engine.current?.zoom(factor)} reset={home} full={toggleFull} immersive={full}/>
      <Toolbar mode={mode} change={changeMode} count={count} save={() => setModal({ kind: "draw" })} cancel={cancelMode}
        undo={undo} redo={redo} redoable={!!sketch.undone.length} traveling={traveling} visit={visit}/>
      {menu && <div className="menu-dismiss" onClick={() => setMenu(null)} aria-hidden="true"/>}
      <Header menu={menu} toggle={setMenu} home={home} sound={sound} play={play} library={library} choose={choose} loaded={loaded} surprise={() => visit(0, false)} onExit={onExit}/>
      {menu === "settings" && <SettingsPanel options={options} update={toggleOption} close={() => setMenu(null)} help={() => { setMenu(null); setModal({ kind: "help" }); }}/>}
      {(menu === "saved" || menu === "browse") && <CollectionPanel key={menu} browse={menu === "browse"} library={library} choose={choose}
        draw={() => { setMenu(null); if (mode !== "draw") changeMode("draw"); }} close={() => setMenu(null)} loaded={loaded}/>}
    </div>
    {quiet && <QuietModeButton leave={() => setQuiet(false)}/>}
    {modal && <Editor modal={modal} library={library} close={() => setModal(null)} commit={commit} draft={sketch.path}/>}
    {toast && !menu && !modal && <div className="toast glass" role="status">{toast.error ? <CircleAlert size={17}/> : <Sparkles size={17}/>}{toast.text}</div>}
  </main>;
}
