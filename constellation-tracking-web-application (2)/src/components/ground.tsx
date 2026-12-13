"use client";

import { type CSSProperties, useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ChevronRight, Footprints, Moon, Sparkles, Telescope as TelescopeIcon, TreePine, X } from "lucide-react";
import { label, stars } from "@/sky/catalog";
import { LakeScene, moonState } from "@/sky/lake";
import { Emblem } from "./graphics";

const EYEPIECE = [24436, 27989, 32349, 91262, 11767, 69673, 65474].map(id => stars.get(id)).filter((s): s is NonNullable<typeof s> => !!s);

export default function Ground({ onEnterSky }: { onEnterSky: (star?: number) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<LakeScene | null>(null);
  const hold = useRef<number | null>(null);
  const [lying, setLying] = useState(false);
  const [scope, setScope] = useState(false);
  const [focus, setFocus] = useState(EYEPIECE[0]?.id);
  const [hint, setHint] = useState(true);
  const [entering, setEntering] = useState(false);
  const [moon, setMoon] = useState(() => moonState());
  const [clock, setClock] = useState("");
  const [walked, setWalked] = useState(0);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lake = new LakeScene(canvas.current!, reduce);
    lake.onTelescope = () => { setHint(false); setScope(true); };
    scene.current = lake;
    const tick = window.setInterval(() => {
      setMoon(moonState());
      setClock(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    }, 15000);
    setClock(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    return () => { window.clearInterval(tick); lake.destroy(); scene.current = null; };
  }, []);

  useEffect(() => { scene.current?.setLying(lying); }, [lying]);

  const enter = useCallback((star?: number) => {
    setEntering(true);
    window.setTimeout(() => onEnterSky(star), 760);
  }, [onEnterSky]);

  useEffect(() => {
    function key(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
      const key = event.key.toLowerCase();
      if (key === "escape") { setScope(false); return; }
      if (scope) return;
      if (key === "arrowleft" || key === "a") { event.preventDefault(); step(-.16); }
      if (key === "arrowright" || key === "d") { event.preventDefault(); step(.16); }
      if (key === "l") setLying(value => !value);
      if (key === "t") setScope(true);
      if (key === "enter" && lying) enter();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  function step(delta: number) {
    setHint(false);
    scene.current?.walkBy(delta);
    setWalked(value => Math.max(-1, Math.min(1, value + delta)));
  }
  function beginWalk(direction: number) {
    step(direction * .07);
    hold.current = window.setInterval(() => step(direction * .045), 90);
  }
  function endWalk() { if (hold.current) window.clearInterval(hold.current); hold.current = null; }
  const activeStar = stars.get(focus || 24436) || EYEPIECE[0];

  return <main className={`lakeside ${lying ? "is-lying" : ""} ${scope ? "is-scoping" : ""}`}>
    <h1 className="sr-only">A lakeside at night. Walk to the shore, lie down, or look through the telescope.</h1>
    <canvas ref={canvas} className="lake-canvas" aria-label="A dark lake at night with trees, a moon and stars. Drag sideways or use the walking buttons."/>

    <header className="lake-top">
      <span className="wordmark as-label"><Emblem/>Asteria</span>
      <div className="lake-moon" title="Moon phase and local time">
        <Moon size={16}/><span>{moon.name} · {moon.illumination}%</span><i/>{clock}
      </div>
    </header>

    <div className="lake-location" aria-hidden="true"><span>Lakeside</span><i/></div>

    {hint && <aside className="lake-hint glass pop">
      <button type="button" className="bare-btn" aria-label="Dismiss hint" onClick={() => setHint(false)}><X size={15}/></button>
      <strong>You are at the lake.</strong>
      <p>Drag the scene or use the arrows to walk. Lie down to look up, or look through the telescope.</p>
    </aside>}

    <div className="lake-actions">
      {!lying ? <div className="walk-pad glass" role="group" aria-label="Walk">
        <button type="button" aria-label="Walk left" onPointerDown={() => beginWalk(-1)} onPointerUp={endWalk} onPointerLeave={endWalk} onPointerCancel={endWalk} onKeyDown={event => { if (event.key === "Enter") endWalk(); }}><ArrowLeft size={19}/></button>
        <button type="button" className="walk-label" aria-label="Walk forward" onClick={() => step(walked > .7 ? -.2 : .2)}><Footprints size={17}/>Walk</button>
        <button type="button" aria-label="Walk right" onPointerDown={() => beginWalk(1)} onPointerUp={endWalk} onPointerLeave={endWalk} onPointerCancel={endWalk}><ArrowRight size={19}/></button>
      </div> : <button type="button" className="primary-btn gaze" onClick={() => enter()}><Sparkles size={18}/>Gaze at the sky</button>}

      <div className="scene-dock glass" role="group" aria-label="Lakeside actions">
        <button type="button" aria-pressed={lying} className={lying ? "active" : ""} onClick={() => { setHint(false); setLying(value => !value); }} title={lying ? "Stand up  ·  L" : "Lie down  ·  L"}>
          <TreePine size={19}/>{lying ? "Stand up" : "Lie down"}
        </button>
        <button type="button" onClick={() => { setHint(false); setScope(true); }} title="Look through the telescope  ·  T">
          <TelescopeIcon size={20}/>Telescope
        </button>
        <button type="button" className="atlas-entry" onClick={() => enter()} title="Open the complete sky">
          Star atlas<ChevronRight size={16}/>
        </button>
      </div>
    </div>

    {scope && <div className="scope-layer" role="dialog" aria-modal="true" aria-label="Telescope eyepiece">
      <div className="scope" style={{ "--focus": activeStar ? label(activeStar) : "" } as CSSProperties}>
        <div className="scope-glass">
          <div className="scope-stars" aria-hidden="true"/>
          <div className="scope-crosshair" aria-hidden="true"/>
          <div className="scope-target"><i/><span>{activeStar ? label(activeStar) : "A distant star"}</span></div>
          <div className="scope-objective" aria-hidden="true"/>
        </div>
        <div className="scope-glow" aria-hidden="true"/>
      </div>
      <section className="scope-panel surface pop" aria-label="Eyepiece controls">
        <div className="menu-heading"><h2>Through the eyepiece</h2><button type="button" className="bare-btn" aria-label="Leave the telescope" onClick={() => setScope(false)}><X size={19}/></button></div>
        <p className="scope-copy">The optics settle. Choose a light to bring into the atlas, or simply open the whole sky.</p>
        <div className="scope-stars-list">
          {EYEPIECE.map(star => <button type="button" key={star.id} className={star.id === focus ? "active" : ""} onClick={() => setFocus(star.id)}>
            <i/><span>{label(star)}</span><small>{star.mag.toFixed(2)} mag</small>
          </button>)}
        </div>
        <button type="button" className="primary-btn full" onClick={() => enter(activeStar?.id)}><Sparkles size={17}/>Open star atlas here</button>
        <button type="button" className="text-btn full" onClick={() => { setScope(false); setLying(true); }}>Lie back and look up</button>
      </section>
    </div>}

    {entering && <div className="sky-transition" aria-hidden="true"><span/></div>}
  </main>;
}
