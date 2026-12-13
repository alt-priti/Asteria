"use client";

import { useState } from "react";
import Ground from "./ground";
import Observatory from "./observatory";

// The night shore is the front door. The full atlas keeps all of its existing
// state, styling and controls and mounts when the visitor looks up.
export default function AsteriaExperience() {
  const [view, setView] = useState<"ground" | "sky">("ground");
  const [focus, setFocus] = useState<number | undefined>(undefined);
  return view === "ground"
    ? <Ground onEnterSky={star => { setFocus(star); setView("sky"); }} />
    : <Observatory key={focus ?? "atlas"} initialStar={focus} onExit={() => { setFocus(undefined); setView("ground"); }} />;
}
