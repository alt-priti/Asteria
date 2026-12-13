"use client";

import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { Check, Download, ExternalLink, LoaderCircle, Trash2, X } from "lucide-react";
import { label, type Star } from "@/sky/catalog";
import { type Drawing, NAME_LIMIT, normalizeName, PATH_COLORS, randomKey, type StarNote } from "@/sky/model";
import type { Library } from "@/sky/use-library";
import { SkyGlyph, StarArt } from "./graphics";

export type Modal = { kind: "name"; star: Star } | { kind: "draw"; saved?: Drawing } |
  { kind: "delete"; saved: Drawing } | { kind: "help" };

type Commit = (item: Drawing | StarNote, remove: boolean) => Promise<boolean>;
const paletteNames = ["Lavender", "Blue", "Mint", "Gold", "Rose"];

function Dialog({ children, close, pending }: { children: ReactNode; close: () => void; pending?: boolean }) {
  const element = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = element.current!;
    dialog.showModal();
    dialog.querySelector("input")?.select();
    return () => dialog.close();
  }, []);
  return <dialog ref={element} className="dialog surface" aria-labelledby="dialog-title"
    onClick={event => { if (event.target === element.current && !pending) close(); }}
    onCancel={event => { event.preventDefault(); if (!pending) close(); }}>
    <div className="dialog-inner">
      <button type="button" aria-label="Close dialog" className="close-card" disabled={pending} onClick={close}><X size={18}/></button>
      {children}
    </div>
  </dialog>;
}

function Help({ close }: { close: () => void }) {
  return <Dialog close={close}>
    <h2 id="dialog-title">Explore Asteria</h2>
    <p>Drag the sky to move around. Pinch or scroll to zoom, and select a star to fly to it. Select a constellation’s name to see its stars.</p>
    <div className="shortcuts">
      <div>Search the sky<kbd>/</kbd></div><div>Pan the map<kbd>← ↑ ↓ →</kbd></div>
      <div>Zoom<kbd>− / +</kbd></div><div>Name a star<kbd>N</kbd></div>
      <div>Draw a constellation<kbd>D</kbd></div><div>Undo a point<kbd>⌫</kbd></div>
      <div>Return to Orion<kbd>H</kbd></div><div>Close or exit<kbd>Esc</kbd></div>
    </div>
    <p>In Draw mode, select two or more stars in order. Tap the first star again to close a shape. Your names, bookmarks, and drawings are saved to My Sky for this browser.</p>
    <p className="data-intro">J2000 map using HYG v4.1, NASA HEASARC BSC5P and IAU figures. The nebula, flight effects and stellar portraits are illustrations.</p>
    <div className="dialog-links"><a href="/credits.txt" target="_blank" rel="noopener noreferrer">Data credits<ExternalLink size={14}/></a>
      <a href="/asteria-source.zip" download>Source code<Download size={15}/></a></div>
  </Dialog>;
}

export function Editor({ modal, close, commit, library, draft }: {
  modal: Modal; close: () => void; commit: Commit; library: Library; draft: number[];
}) {
  const star = modal.kind === "name" ? modal.star : undefined;
  const note = star ? library.notes.get(star.id) : undefined;
  const original = modal.kind === "draw" || modal.kind === "delete" ? modal.saved : undefined;
  const [name, setName] = useState(note?.name || original?.name || "");
  const [color, setColor] = useState(original?.color || PATH_COLORS[0]);
  const [error, setError] = useState("");
  const [clear, setClear] = useState(false);
  if (modal.kind === "help") return <Help close={close}/>;
  const points = original?.stars || draft;
  const deleting = modal.kind === "delete" || clear;
  const heading = deleting ? star ? "Remove personal name?" : "Delete constellation?"
    : star ? note?.name ? "Edit star name" : "Name a star" : original ? "Edit constellation" : "Save constellation";
  const caption = deleting ? star ? `This star will appear as ${label(star)} again.` : `“${original?.name}” will be removed from My Sky and the map.`
    : star ? `${label(star)} · Only your sky will show this name.` : `${new Set(points).size} stars · Saved to My Sky`;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (library.pending) return;
    const title = normalizeName(name);
    if (!deleting && (!title || title.length > NAME_LIMIT)) {
      setError(`Enter a name of up to ${NAME_LIMIT} characters.`); return;
    }
    if (!deleting && (star ? Array.from(library.names).some(([id, text]) => star.id !== id && text.toLowerCase() === title.toLowerCase())
      : library.drawings.some(f => f.id !== original?.id && f.name.toLowerCase() === title.toLowerCase()))) {
      setError("You’ve used this name before. Try a different one."); return;
    }
    let next: Drawing | StarNote;
    if (star) next = { type: "star", star: star.id, name: title, pinned: !!note?.pinned };
    else next = { type: "drawing", id: original?.id || randomKey(), name: title, stars: points, color };
    if (deleting && (original || note)) next = (original || note)!;
    const done = await commit(next, deleting);
    if (!done) setError("Couldn’t save your changes. Please try again.");
  }

  return <Dialog close={close} pending={library.pending}>
    <form onSubmit={submit}>
      <div className="dialog-art">{star ? <StarArt star={star}/> : <SkyGlyph figure={{ code: "preview", name: "", paths: [points], color }}/> }</div>
      <h2 id="dialog-title">{heading}</h2><p className="dialog-caption">{caption}</p>
      {!deleting && <>
        <label className="field-label" htmlFor="creation-name">{star ? "Star name" : "Constellation name"}</label>
        <div className="field-wrap">
          <input type="text" required id="creation-name" value={name} maxLength={NAME_LIMIT} autoComplete="off" onChange={event => { setName(event.target.value); setError(""); }} placeholder={star ? "Give this star a name" : "Name your constellation"}/>
          <span>{name.length}/{NAME_LIMIT}</span>
        </div>
        {!star && <fieldset className="palette"><legend>Line color</legend>
          {PATH_COLORS.map((c, i) => <button type="button" key={c} aria-label={paletteNames[i]} aria-pressed={color === c} style={{ backgroundColor: c }} onClick={() => setColor(c)}>{color === c && <Check size={16} strokeWidth={2.75}/>}</button>)}
        </fieldset>}
      </>}
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="form-actions">
        <button className="secondary-btn" disabled={library.pending} type="button" onClick={() => clear ? setClear(false) : close()}>Cancel</button>
        <button className={`primary-btn${deleting ? " danger" : ""}`} type="submit" disabled={library.pending || (!deleting && !name.trim())}>
          {library.pending ? <LoaderCircle className="spin" size={17}/> : deleting ? <Trash2 size={16}/> : <Check size={17}/>}
          {deleting ? star ? "Remove" : "Delete" : star ? "Save name" : original ? "Save changes" : "Save constellation"}
        </button>
      </div>
      {note?.name && !clear && <button className="text-btn full" type="button" onClick={() => { setError(""); setClear(true); }}>Remove name</button>}
    </form>
  </Dialog>;
}
