"use client";
import { Pic } from "@/components/icon";
import { Hover } from "@/components/hover";
import { useState } from "react";
type G = { id: string; name: string; type: string; tagString: string; tier: number; weapon?: string; description: string; icon?: string };
type A = { name: string; nodes: { id: number; name: string; type: string; stats: string[]; icon?: string }[] };
type U = { name: string; base: string; kind: string; mods: string[]; icon?: string };
const Tile = ({ icon, name, sub, card, square }: { icon?: string; name: string; sub: string; card: React.ReactNode; square?: boolean }) => <Hover className={`node ${square ? "square" : ""}`} card={card}><Pic src={icon} name={name} size={40} /><span>{name}<small className="dim">{sub}</small></span></Hover>;
export function Codex({ asc, gems, uniques }: { asc: A[]; gems: G[]; uniques: U[] }) {
  const [tab, setTab] = useState("Skills"), [kind, setKind] = useState("All"), [q, setQ] = useState("");
  const has = (t: string) => t.toLowerCase().includes(q.toLowerCase());
  const kinds = { All: () => true, Daggers: (g: G) => /Dagger/.test(g.weapon ?? ""), Traps: (g: G) => /\bTrap\b/.test(g.tagString ?? ""), "Everything else": (g: G) => !/Dagger/.test(g.weapon ?? "") && !/\bTrap\b/.test(g.tagString ?? "") } as Record<string, (g: G) => boolean>;
  const shown = gems.filter(kinds[kind]).filter((g) => has(`${g.name} ${g.description} ${g.tagString}`));
  const a = asc.find((x) => x.name === tab);
  return <div className="stack wide"><div className="tabs" role="group" aria-label="Section">{["Skills", ...asc.map((x) => x.name), "Uniques"].map((t) => <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{t}</button>)}</div>
    <input type="search" aria-label="Search this tab" placeholder="Search, for example poison or stealth" value={q} onChange={(e) => setQ(e.target.value)} />
    {tab === "Skills" && <><div className="chips">{Object.keys(kinds).map((k) => <button key={k} className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>{k}</button>)}</div>
      {[...new Set(shown.map((g) => g.tier))].map((t) => <section key={t}><h3>{t ? `Tier ${t}` : "Granted by gear or passives"}</h3><div className="nodes">{shown.filter((g) => g.tier === t).map((g) => <Tile key={g.id} icon={g.icon} name={g.name} sub={g.weapon ?? (/\bTrap\b/.test(g.tagString) ? "Trap" : g.tagString.split(", ")[0])} square
        card={<><header className="GEM"><b>{g.name}</b><span>{g.type}{g.tier ? `, tier ${g.tier}` : ""}{g.weapon ? `, needs ${g.weapon}` : ""}</span></header><p>{g.description}</p><p className="dim">{g.tagString}</p></>} />)}</div></section>)}</>}
    {a && <><h2>Notables</h2><div className="opts two">{a.nodes.filter((n) => n.type !== "Normal" && has(`${n.name} ${n.stats.join(" ")}`)).map((n) => <div className="with top-line" key={n.id}><Pic src={n.icon} name={n.name} size={44} /><div><b>{n.name}</b><p className="small soft">{n.stats.join(". ")}</p></div></div>)}</div>
      <h2>Small passives</h2><table><tbody>{a.nodes.filter((n) => n.type === "Normal" && has(`${n.name} ${n.stats.join(" ")}`)).map((n) => <tr key={n.id}><td><span className="with"><Pic src={n.icon} name={n.name} size={26} />{n.name}</span></td><td className="soft">{n.stats.join(". ")}</td></tr>)}</tbody></table></>}
    {tab === "Uniques" && <div className="nodes">{uniques.filter((u) => has(`${u.name} ${u.base} ${u.mods.join(" ")}`)).map((u) => <Tile key={u.name + u.base} icon={u.icon} name={u.name} sub={u.base} square card={<><header className="UNIQUE"><b>{u.name}</b><span>{u.base}</span></header><ul>{u.mods.map((m, i) => <li key={i}>{m}</li>)}</ul></>} />)}</div>}</div>;
}
