"use client";

import { type Ref, useImperativeHandle, useState } from "react";
import { Bookmark, Check, ChevronLeft, ChevronRight, CircleHelp, Compass, Crosshair, Download, Grid2X2, LocateFixed, Maximize, Minimize, Minus, Moon, Orbit, PencilLine, Plus, Redo2, Settings, Shuffle, Sparkles, Tags, Undo2, Volume2, VolumeX, X } from "lucide-react";
import { formatCoordinates } from "@/sky/catalog";
import { HOME, type Camera } from "@/sky/geometry";
import { type Mode, type Options } from "@/sky/model";
import type { Library } from "@/sky/use-library";
import { type Destination, Finder, type Menu } from "./catalog-browser";
import { ConstellationIcon, Emblem, SkyCompass } from "./graphics";

export function Header({ menu, toggle, home, sound, play, library, choose, loaded, surprise, onExit }: {
  menu: Menu; toggle: (value: Menu) => void; home: () => void; sound: boolean; play: () => void;
  library: Library; choose: (p: Destination) => void; loaded: boolean; surprise: () => void; onExit?: () => void;
}) {
  const soundAction = sound ? "Mute ambient sound" : "Enable ambient sound";
  return <header className={`top-bar${menu === "search" ? " searching" : ""}`}>
    <button type="button" className="wordmark" onClick={home} title="Return to Orion" aria-label="Asteria home"><Emblem/>Asteria</button>
    <Finder open={menu === "search"} menu={toggle} library={library} choose={choose} surprise={surprise} loaded={loaded}/>
    <nav className="header-actions" aria-label="Sky tools">
      {onExit && <button type="button" className="lake-return glass" onClick={onExit} title="Return to the lake" aria-label="Return to the lakeside"><Moon size={18}/><span>Lakeside</span></button>}
      <button type="button" className="my-sky glass" aria-label="My Sky" aria-expanded={menu === "saved"} onClick={() => toggle(menu === "saved" ? null : "saved")}><Bookmark size={18}/><span>My Sky</span></button>
      <button type="button" className="round-btn sound-btn" aria-label={soundAction} aria-pressed={sound} data-tip={soundAction} onClick={play}>{sound ? <Volume2 size={20}/> : <VolumeX size={20}/>}</button>
      <button type="button" className="round-btn" aria-label="Settings" aria-expanded={menu === "settings"} data-tip="Settings" onClick={() => toggle(menu === "settings" ? null : "settings")}><Settings size={20}/></button>
    </nav>
  </header>;
}

export function SettingsPanel({ options, update, close, help }: {
  options: Options; update: (key: keyof Options) => void; close: () => void; help: () => void;
}) {
  const switches = [
    { id: "labels", label: "Sky labels", icon: Tags },
    { id: "lines", label: "Constellation lines", icon: ConstellationIcon },
    { id: "grid", label: "Coordinate grid", icon: Grid2X2 },
    { id: "nebula", label: "Nebula backdrop", icon: Sparkles },
    { id: "motion", label: "Motion effects", icon: Orbit },
  ] as const;
  return <aside className="surface menu-panel settings pop" aria-label="Sky settings">
    <div className="menu-heading"><h2>Settings</h2><button className="bare-btn" type="button" aria-label="Close settings" onClick={close}><X size={20}/></button></div>
    <div className="setting-options">
      {switches.map(({ id, label, icon: Icon }) => <button type="button" key={id} role="switch" aria-checked={options[id]} onClick={() => update(id)}>
        <Icon size={18}/>{label}<span className="switch"/>
      </button>)}
    </div>
    <div className="setting-links">
      <button type="button" onClick={help}><CircleHelp size={18}/>How to explore<ChevronRight size={16}/></button>
      <a href="/asteria-source.zip" download><Download size={18}/>Download source code</a>
    </div>
  </aside>;
}

type ModeProps = {
  mode: Mode; change: (mode: Mode) => void; count: number; save: () => void; undo: () => void; redo: () => void; redoable: boolean;
  cancel: () => void; traveling: boolean; visit: (direction: number) => void;
};
export function Toolbar({ mode, change, count, save, undo, redo, redoable, cancel, traveling, visit }: ModeProps) {
  return <div className="mode-anchor">
    {mode !== "explore" && <div className={`mode-hint glass ${mode === "draw" ? "drawing" : ""}`}>
      {mode === "draw" ? <>
        <span className="hint-title">{count === 0 ? "Select stars to connect" : `${count} ${count === 1 ? "star" : "stars"}`}</span>
        <div className="history-btns">
          <button className="bare-btn" type="button" onClick={undo} disabled={!count} aria-label="Undo last point" title="Undo"><Undo2 size={18}/></button>
          <button className="bare-btn" type="button" onClick={redo} disabled={!redoable} aria-label="Redo last point" title="Redo"><Redo2 size={18}/></button>
        </div>
        <button type="button" className="primary-btn save-drawing" disabled={count < 2} onClick={save}><Check size={16}/>Save</button>
      </> : <span className="hint-title">Select a star to give it a name</span>}
      <button type="button" className="bare-btn" onClick={cancel} aria-label="Exit mode"><X size={17}/></button>
    </div>}
    {traveling ? <div className="mode-dock glass traveling" aria-label="Visit another star">
      <button type="button" onClick={() => visit(-1)} aria-label="Previous star" data-tip="Previous star"><ChevronLeft size={20}/></button>
      <button className="active" type="button" onClick={() => visit(0)}><Shuffle size={18}/>Random star</button>
      <button type="button" onClick={() => visit(1)} aria-label="Next star" data-tip="Next star"><ChevronRight size={20}/></button>
    </div> : <div className="mode-dock glass" role="group" aria-label="Map mode">
      <button type="button" aria-label="Explore" className={mode === "explore" ? "active" : ""} aria-pressed={mode === "explore"} onClick={() => change("explore")} data-tip={mode === "explore" ? "Browse constellations" : "Explore the sky"}><Compass size={20}/>Explore</button>
      <button type="button" aria-label="Name star" aria-keyshortcuts="N" className={mode === "name" ? "active" : ""} aria-pressed={mode === "name"} onClick={() => change("name")} data-tip="Name a star  ·  N"><PencilLine size={19}/>Name star</button>
      <button type="button" aria-label="Draw" aria-keyshortcuts="D" className={mode === "draw" ? "active" : ""} aria-pressed={mode === "draw"} onClick={() => change("draw")} data-tip="Draw a constellation  ·  D"><ConstellationIcon size={21}/>Draw</button>
    </div>}
  </div>;
}

export type Readout = { update: (view: Camera) => void };
export function NavigationTools({ ref, zoom, reset, full, immersive }: {
  ref: Ref<Readout>; zoom: (factor: number) => void; reset: () => void; full: () => void; immersive: boolean;
}) {
  const [camera, setCamera] = useState(HOME);
  useImperativeHandle(ref, () => ({ update: setCamera }), []);
  const pos = formatCoordinates(camera.ra, camera.dec);
  return <>
    <div className="coordinates" title="Map center · J2000 right ascension and declination">
      <SkyCompass/><div className="coordinate-values"><span>RA</span><b>{pos.ra}</b><span>DEC</span><b>{pos.dec}</b></div>
    </div>
    <div className="nav-tools" role="group" aria-label="Map controls">
      <div className="zoom glass">
        <button type="button" onClick={() => zoom(1 / 1.34)} aria-label="Zoom out" data-tip="Zoom out"><Minus size={18}/></button>
        <span aria-label="Zoom level" className="zoom-level">{camera.zoom.toFixed(1)}×</span>
        <button type="button" onClick={() => zoom(1.34)} aria-label="Zoom in" data-tip="Zoom in"><Plus size={18}/></button>
      </div>
      <button type="button" onClick={reset} className="round-btn reset-btn" data-tip="Recenter on Orion" aria-label="Recenter on Orion"><LocateFixed size={20}/></button>
      <button type="button" onClick={full} className="round-btn fullscreen-btn" aria-label={immersive ? "Exit full screen" : "Full screen"} data-tip={immersive ? "Exit full screen" : "Full screen"}>{immersive ? <Minimize size={19}/> : <Maximize size={19}/>}</button>
    </div>
  </>;
}

export function QuietModeButton({ leave }: { leave: () => void }) {
  return <button className="quiet-exit round-btn" type="button" onClick={leave} aria-label="Show controls"><Crosshair size={20}/></button>;
}
