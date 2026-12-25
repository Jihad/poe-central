"use client";
import { useMemo, useState } from "react";
import { Icon } from "@/components/icon";
import { price, signed } from "@/lib/format";
import type { LibraryItem } from "@/lib/classify";

type P = Record<string, { d: number; i: string; c: number }>;
const MODES = [["origin", "Where it drops"], ["action", "What it does"], ["target", "What it works on"], ["family", "Type"], ["value", "Value"], ["added", "When it was added"]] as const;
type Mode = (typeof MODES)[number][0];
const VALUE = ["10 divine or more", "1 to 10 divine", "Under 1 divine", "Under 10 exalted", "Under 1 exalted", "No price"];
const INTRO: Record<string, string> = {
  "General drops": "No special source is listed. Kill monsters and open chests anywhere.",
  "Not obtainable or unknown": "Listed in the game data, but nobody has a known way to get these.",
  "Conquerors of Wraeclast": "This season's league: castles, their warlords and Sanguar monsters.",
  "Made from uniques (Aldur's Legacy)": "Socket Aldur's Legacy into the matching unique to turn it into a rune.",
};
export function Atlas({ items, prices, rates }: { items: LibraryItem[]; prices: P; rates: { exalted: number } }) {
  const [mode, setMode] = useState<Mode>("origin"), [q, setQ] = useState(""), [pick, setPick] = useState<string>(""), [open, setOpen] = useState<Record<string, boolean>>({});
  const groups = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean), map = new Map<string, LibraryItem[]>();
    const value = (i: LibraryItem) => { const p = prices[i.name]; if (!p) return VALUE[5]; const ex = p.d * rates.exalted; return p.d >= 10 ? VALUE[0] : p.d >= 1 ? VALUE[1] : ex >= 10 ? VALUE[2] : ex >= 1 ? VALUE[3] : VALUE[4]; };
    for (const i of items) {
      const text = `${i.name} ${i.description} ${i.source} ${i.origin} ${i.family} ${i.action}`.toLowerCase();
      if (!words.every((w) => text.includes(w))) continue;
      const keys = mode === "value" ? [value(i)] : mode === "added" ? [i.added ? `Version ${i.added}` : "Unknown version"] : mode === "target" ? i.target : [i[mode]];
      for (const k of keys) (map.get(k) ?? map.set(k, []).get(k)!).push(i);
    }
    const worth = (i: LibraryItem) => prices[i.name]?.d ?? -1;
    const last = (k: string) => /Not obtainable|No price|Unknown version|Material or/.test(k) ? 1 : 0;
    return [...map].map(([k, v]) => [k, v.sort((a, b) => worth(b) - worth(a) || a.name.localeCompare(b.name))] as const)
      .sort(([a, x], [b, y]) => last(a) - last(b) || (mode === "value" ? VALUE.indexOf(a) - VALUE.indexOf(b) : mode === "added" ? b.localeCompare(a, undefined, { numeric: true }) : y.length - x.length));
  }, [items, prices, rates, mode, q]);
  const sel = items.find((i) => i.name === pick), sp = sel && prices[sel.name];
  return <div className="stack" style={{ gap: 26 }}>
    <div className="stack"><div className="chips" aria-label="Group by">{MODES.map(([k, l]) => <button key={k} className="chip" aria-pressed={mode === k} onClick={() => setMode(k)}>{l}</button>)}</div>
      <input type="search" aria-label="Search" placeholder="Search a name, an effect or a place, such as Delirium" value={q} onChange={(e) => setQ(e.target.value)} /></div>
    <div className="atlas"><div className="stack" style={{ gap: 30 }}>
      {!groups.length && <p className="soft">Nothing matches "{q}".</p>}
      {groups.map(([k, list]) => { const all = open[k] || !!q, shown = all ? list : list.slice(0, 12); return <section key={k}>
        <div className="section-h"><h2>{k}</h2><span className="dim">{list.length}</span></div>{INTRO[k] && <p className="soft small" style={{ marginBottom: 6 }}>{INTRO[k]}</p>}
        <div className="orbs">{shown.map((i) => <button key={i.name} className="orb" aria-expanded={pick === i.name} onClick={() => setPick(pick === i.name ? "" : i.name)}><Icon src={prices[i.name]?.i} name={i.name} /><span>{i.name}</span><span className="small soft num">{prices[i.name] ? price(prices[i.name].d, rates) : ""}</span></button>)}</div>
        {list.length > shown.length && <button className="link" style={{ marginTop: 8 }} onClick={() => setOpen({ ...open, [k]: true })}>Show all {list.length}</button>}</section>; })}</div>
      <aside className={`panel detail stack ${sel ? "" : "empty"}`} aria-live="polite">{sel ? <><div className="row between" style={{ flexWrap: "nowrap", alignItems: "start" }}><h2>{sel.name}</h2><button className="btn mini" onClick={() => setPick("")}>Close</button></div>
        <div className="chips"><span className="tag">{sel.family}</span><span className="tag">{sel.origin}</span></div>
        {sp && <p><strong>{price(sp.d, rates)}</strong> <span className="soft">({signed(sp.c, 0)} over 7 days)</span></p>}
        {sel.description && <div><h3>What it does</h3><p className="soft pre">{sel.description}</p></div>}
        {sel.help && <p className="small dim pre">{sel.help}</p>}
        <div><h3>Where it drops</h3><p className="soft pre">{sel.source || (sel.origin === "General drops" ? "No special source is listed." : `Linked to ${sel.origin}. The wiki gives no details.`)}</p>{sel.level > 1 && <p className="small dim">From area level {sel.level}</p>}</div>
        <a href={`https://www.poe2wiki.net/wiki/${encodeURIComponent(sel.page.replace(/ /g, "_"))}`} target="_blank" rel="noreferrer">Open on the wiki</a></> : <p className="soft">Pick a currency to see what it does and where to get it.</p>}</aside></div></div>;
}
