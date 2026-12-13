"use client";

import { type ReactNode, useState } from "react";
import { ArrowLeft, Bookmark, ChevronDown, ChevronRight, ChevronUp, Crosshair, Hash, LocateFixed, MoveHorizontal, Navigation, Orbit, Pencil, PencilLine, Sparkles, SunMedium, Trash2, X } from "lucide-react";
import { alias, distanceText, figureByCode, formatCoordinates, label, members, type Star, starColor, starId, starKind } from "@/sky/catalog";
import type { Drawing, Figure } from "@/sky/model";
import type { Library } from "@/sky/use-library";
import type { Destination } from "./catalog-browser";
import { ConstellationIcon, SkyGlyph, StarArt } from "./graphics";

function SaveButton({ active, toggle, disabled }: { active: boolean; toggle: () => void; disabled: boolean }) {
  const text = active ? "Remove bookmark" : "Save to My Sky";
  return <button type="button" disabled={disabled} className={`bare-btn bookmark ${active ? "is-saved" : ""}`} aria-label={text} aria-pressed={active} title={text} onClick={toggle}>
    <Bookmark size={21} strokeWidth={1.75} fill={active ? "currentColor" : "none"}/>
  </button>;
}

function DetailShell({ title, subtitle, art, action, travel, close, children }: {
  title: string; subtitle: ReactNode; art: ReactNode; action: ReactNode; travel?: boolean; close: () => void; children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  return <aside className={`detail-panel surface pop ${expanded ? "expanded" : "collapsed"} ${travel ? "on-arrival" : ""}`} aria-label={`${title} details`}>
    <button className="close-card" aria-label="Close details" type="button" onClick={close}><X size={18}/></button>
    <button className="collapse-card bare-btn" aria-label="Collapse details" type="button" onClick={() => setExpanded(false)}><ChevronDown size={20}/></button>
    <div className="card-summary">
      <button type="button" className="expand-summary" onClick={() => setExpanded(true)} aria-label={`Show details for ${title}`}>
        <span className="summary-image">{art}</span><span className="summary-text"><strong>{title}</strong><small>{subtitle}</small></span>
        <ChevronUp size={16}/>
      </button>{action}
    </div>
    <div className="full-details scroll-area" onClick={event => {
      // A flight or a centering action should reveal the map on phones.
      if ((event.target as Element).closest(".primary-btn")) setExpanded(false);
    }}>
      {travel ? <div className="arrival-tag"><Sparkles size={16}/>Stellar close-up</div> : <div className="card-landscape">{art}</div>}
      <div className="card-content">{children}</div>
    </div>
  </aside>;
}

export function StarDetails({ star, library, bookmark, travel, fly, close, choose, rename }: {
  star: Star; library: Library; bookmark: () => void; travel: boolean; fly: () => void;
  close: () => void; choose: (target: Destination) => void; rename: () => void;
}) {
  const note = library.notes.get(star.id);
  const title = label(star, library.names);
  const figure = figureByCode.get(star.con)!;
  const coordinates = formatCoordinates(star.ra, star.dec);
  const color = starColor(star);
  const subtitle = <><i className="color-dot" style={{ color }}/>{starKind(star)}</>;
  const flyIcon = travel ? <ArrowLeft size={18}/> : <Navigation size={18} strokeWidth={2}/>;
  return <DetailShell title={title} art={<StarArt star={star}/>} subtitle={subtitle} close={close} travel={travel}
    action={<button type="button" className="primary-btn" onClick={fly}>{flyIcon}{travel ? "Back" : "Fly"}</button>}>
    <div className="name-row"><h2>{title}</h2>
      {note?.name && <button type="button" className="bare-btn edit-name" onClick={rename} aria-label="Edit star name" title="Edit star name"><Pencil size={16}/></button>}
      <SaveButton disabled={library.pending} active={!!note?.pinned} toggle={bookmark}/>
    </div>
    <div className="subtitle">{subtitle}</div>
    {note?.name && <div className="original-label">{star.name || starId(star.id)} · Personal name</div>}
    <dl className="stats">
      <div><dt><ConstellationIcon size={17}/>Constellation</dt><dd><button type="button" className="figure-link" title={`Explore ${figure.name}`} onClick={() => choose(figure)}>{figure.name}</button></dd></div>
      <div><dt><MoveHorizontal size={17}/>Distance</dt><dd title="Light-years">{distanceText(star)}</dd></div>
      <div><dt><SunMedium size={18}/>Magnitude</dt><dd title="Apparent visual magnitude">{star.mag.toFixed(2)}</dd></div>
      {travel && <>
        <div><dt><Hash size={17}/>Catalog ID</dt><dd title={alias(star)}>{star.hr ? `HR ${star.hr}` : starId(star.id)}</dd></div>
        <div><dt><Orbit size={17}/>Spectral type</dt><dd>{star.spectrum || "Unknown"}</dd></div>
        <div><dt><Crosshair size={17}/>RA</dt><dd>{coordinates.ra}</dd></div>
        <div><dt><Crosshair size={17}/>Dec</dt><dd>{coordinates.dec}</dd></div>
      </>}
    </dl>
    <button type="button" className="primary-btn full" onClick={fly}>{flyIcon}{travel ? "Back to map" : "Fly to star"}</button>
    {(!star.name || travel) && !note?.name && <button type="button" className="text-btn full" onClick={rename}><PencilLine size={16}/>{star.name ? "Give a personal name" : "Name this star"}</button>}
  </DetailShell>;
}

export function FigureDetails({ figure, drawing, library, bookmark, close, choose, edit, remove }: {
  figure: Figure; drawing?: Drawing; library: Library; bookmark: () => void; close: () => void;
  choose: (p: Destination) => void; edit: () => void; remove: () => void;
}) {
  const nodes = members(figure);
  const subtitle = `${drawing ? "Your constellation" : "Constellation"} · ${nodes.length} stars`;
  return <DetailShell title={figure.name} subtitle={subtitle} art={<SkyGlyph figure={figure}/>} close={close}
    action={<button className="primary-btn" type="button" aria-label="Center on constellation" onClick={() => choose(figure)}><LocateFixed size={18}/></button>}>
    <div className="name-row"><h2>{figure.name}</h2>{drawing ? <button type="button" className="bare-btn edit-name" aria-label="Edit constellation" onClick={edit}><Pencil size={18}/></button>
      : <SaveButton disabled={library.pending} active={library.pins.has(figure.code)} toggle={bookmark}/>}</div>
    <div className="subtitle"><i className="color-dot" style={{ color: figure.color || "#ba9bff" }}/>{subtitle}</div>
    <div className="member-list scroll-area">{nodes.map(star => <button type="button" key={star.id} onClick={() => choose(star)}>
      <span className="member-dot" style={{ color: starColor(star) }}/><span>{label(star, library.names)}</span><ChevronRight size={15}/>
    </button>)}</div>
    <button type="button" className="primary-btn full" onClick={() => choose(figure)}><LocateFixed size={18}/>Center on map</button>
    {drawing && <button type="button" className="text-btn full" onClick={remove}><Trash2 size={15}/>Delete constellation</button>}
  </DetailShell>;
}
