"use client";
import { useMemo, useState } from "react";
type W = { id: string; name: string; description: string };
const TOPICS: [string, RegExp][] = [["Shadow", /^(Stealth|Ambush\w*|Shades?|Impale\w*|Extract\w*|Trap\w*|Darkness|Shadowcloak|Blind\w*|HighAlert|Detonat\w*|Hazard\w*|Killstreak|NecroticPoison|Poison\w*)$/i], ["Staying alive", /Resist|Evasion|Evade|Deflect|EnergyShield|Armour$|Block|Ward$|Recoup|Leech|Stun|Life$|LowLife|FullLife/i], ["Dealing damage", /Critical|Accuracy|Penetrat|Exposure|Ailment|Bleed|Ignite|Shock|Chill|Freeze|Electrocut|Surpassing|Magnitude|Attack|Hit$/i], ["Crafting", /Reforg|Fractur|Desecrat|Corrupt|Mirrored|Quality|Augment|Socket|Rarity|Modifier|Rune|Sanctif|Bloodmark/i], ["Endgame", /Map|Atlas|Waystone|Tablet|Abyss|Breach|Delirium|Ritual|Expedition|Citadel|Tower|Castle|Trial/i]];
export function Glossary({ words, start }: { words: W[]; start: string }) {
  const byId = useMemo(() => new Map(words.map((w) => [w.id, w])), [words]);
  const [q, setQ] = useState(start), [topic, setTopic] = useState(start ? "All" : "Shadow"), [limit, setLimit] = useState(40);
  const text = q.toLowerCase(), re = TOPICS.find(([t]) => t === topic)?.[1];
  const list = words.filter((w) => text ? w.name.toLowerCase().includes(text) || w.description.toLowerCase().includes(text) : !re || re.test(w.id))
    .sort((a, b) => text ? Number(b.name.toLowerCase().startsWith(text)) - Number(a.name.toLowerCase().startsWith(text)) : 0);
  const go = (w: W) => { setQ(w.name); setLimit(40); window.scrollTo({ top: 0 }); };
  const rich = (s: string) => s.split(/(\[[^\]]+\])/g).map((p, i) => { const m = /^\[([^\]|]+)(?:\|([^\]]+))?\]$/.exec(p); if (!m) return p; const w = byId.get(m[1]); return w ? <button key={i} className="term" onClick={() => go(w)}>{m[2] ?? m[1]}</button> : m[2] ?? m[1]; });
  return <div className="stack" style={{ gap: 24 }}><input type="search" aria-label="Search the glossary" placeholder="Search, for example deflect" value={q} onChange={(e) => { setQ(e.target.value); setLimit(40); }} />
    {!q && <div className="chips">{[...TOPICS.map(([t]) => t), "All"].map((t) => <button key={t} className="chip" aria-pressed={topic === t} onClick={() => { setTopic(t); setLimit(40); }}>{t}</button>)}</div>}
    <div>{list.slice(0, limit).map((w) => <article key={w.id} className="stack tight" style={{ padding: "16px 0", borderTop: "1px solid var(--line)" }}><h3>{w.name}</h3><p className="soft pre">{rich(w.description)}</p></article>)}</div>
    {!list.length && <p className="soft">No entry matches "{q}".</p>}{list.length > limit && <div><button className="btn" onClick={() => setLimit(limit + 60)}>Show more</button></div>}</div>;
}
