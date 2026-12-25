"use client";
import { useEffect, useState } from "react";
import { AddToPlan } from "@/components/actions";
import { call, message } from "@/components/client";
import { Glyph, glyphFor } from "@/components/glyph";
import { Hover } from "@/components/hover";
import { Pic } from "@/components/icon";
import { Doll, ItemCard, NodeCard, SlotPicker, slotName } from "@/components/pics";
import { pct, signed, whole } from "@/lib/format";
import type { Item, Mod, Stats } from "@/lib/types";

type Goal = "both" | "damage" | "defence";
const TABS = [["stats", "What to look for"], ["supports", "Support gems"], ["passives", "Next passives"], ["item", "Try an item"]] as const;
const change = (a: Stats, b: Stats) => ({ dmg: pct(a.Damage, b.Damage), ehp: pct(a.TotalEHP, b.TotalEHP) });
const score = (c: { dmg: number; ehp: number }, g: Goal) => (g === "damage" ? c.dmg : g === "defence" ? c.ehp : c.dmg + c.ehp);
const Delta = ({ v }: { v: number }) => <span className={v > 0.05 ? "good" : v < -0.05 ? "bad" : "dim"}>{Math.abs(v) < 0.05 ? <>–<span className="sr">no change</span></> : signed(v)}</span>;

/** A change as a number with a bar behind it, so the biggest gains stand out. */
const Bar = ({ v, max }: { v: number; max: number }) => <span className="gain"><i className={v < 0 ? "neg" : ""} style={{ width: `${Math.min(100, (Math.abs(v) / (max || 1)) * 100)}%` }} /><Delta v={v} /></span>;
const most = (l: { dmg: number; ehp: number }[], k: "dmg" | "ehp") => Math.max(0.1, ...l.map((x) => Math.abs(x[k])));
const Head = () => <div className="opt head" aria-hidden><span /><span /><span>Damage</span><span>Defence</span><span /></div>;

/** Runs one engine request when the tab opens. */
function useEngine<T>(build: number, req: object) {
  const [data, set] = useState<T | null>(null), [error, setError] = useState("");
  const key = JSON.stringify(req);
  useEffect(() => { let on = true; set(null); setError(""); call<T>("/api/engine", "POST", { build, ...JSON.parse(key) }).then((d) => on && set(d), (e) => on && setError(message(e))); return () => { on = false; }; }, [build, key]);
  return { data, error };
}
const State = ({ error }: { error: string }) => error ? <p className="notice error" role="alert">{error}</p> : <p className="soft" role="status">Testing options on your build…</p>;

export function Upgrades({ build, level, items }: { build: number; level: number; items: Item[] }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("stats"), [goal, setGoal] = useState<Goal>("both");
  return <section className="stack" >
    <div className="tabs" role="group" aria-label="Kind of upgrade">{TABS.map(([k, l]) => <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>
    {tab !== "item" && <div className="chips" role="group" aria-label="Sort by">{([["both", "Damage and defence"], ["damage", "Damage"], ["defence", "Defence"]] as const).map(([k, l]) => <button key={k} className="chip" aria-pressed={goal === k} onClick={() => setGoal(k)}>{l}</button>)}</div>}
    {tab === "stats" && <Weights build={build} goal={goal} items={items} />}{tab === "supports" && <Supports build={build} goal={goal} />}{tab === "passives" && <Passives build={build} goal={goal} />}{tab === "item" && <TryItem build={build} level={level} items={items} />}
  </section>;
}

function Weights({ build, goal, items }: { build: number; goal: Goal; items: Item[] }) {
  const worn = items.filter((i) => i.name && !/Flask|Charm|Jewel|Swap/.test(i.slot)), [slot, setSlot] = useState(worn.find((i) => i.slot === "Ring 1")?.slot ?? worn[0]?.slot ?? "");
  const { data, error } = useEngine<{ before: Stats; name: string; rows: { line: string; after: Stats }[] }>(build, { cmd: "weights", slot });
  const all = (data && Array.isArray(data.rows) ? data.rows : []).map((r) => ({ ...r, ...change(r.after, data!.before) })), rows = all.filter((r) => Math.abs(r.dmg) > 0.05 || Math.abs(r.ehp) > 0.05).sort((a, b) => score(b, goal) - score(a, goal)), none = all.filter((r) => !rows.includes(r));
  const half = Math.ceil(rows.length / 2), best = rows.filter((r) => score(r, goal) > 0).slice(0, 3).map((r) => r.line);
  return <><SlotPicker items={worn} picked={slot} onPick={setSlot} />
    {!data ? <State error={error} /> : <><p><b>Next {slotName(slot).replace(/ \d$/, "").toLowerCase()}: </b>{best.length ? <>look for {best.join(", or ")}.</> : "nothing measurable for this goal."} <span className="soft small">Every modifier that can roll on this base, at a common strength, added to the {data.name} you wear.</span></p>
    <div className="opts two">{[rows.slice(0, half), rows.slice(half)].map((col, c) => col.length > 0 && <div key={c}><Head />{col.map((r) => <div className="opt" key={r.line}><Glyph g={glyphFor(r.line)} size={20} /><span>{r.line}</span><Bar v={r.dmg} max={most(rows, "dmg")} /><Bar v={r.ehp} max={most(rows, "ehp")} /></div>)}</div>)}</div>
    {none.length > 0 && <details><summary>{none.length} modifiers that change neither damage nor survival</summary><p className="soft">{none.map((u) => u.line).join("; ")}. Some may still help in ways this does not measure, such as mana or meeting a requirement.</p></details>}</>}</>;
}

/** The line that says when a support works, if it does not simply always work. */
const catchOf = (lines: string[]) => lines.find((l) => /usable after|to use\b|\bon use\b|\bif\b|\bwhile\b|\bwhen\b|\bper\b|against|nearby|within \d/i.test(l));
type Support = { name: string; icon?: string; description?: string; lines: string[]; needs: string[] };
type SupportRes = { before: Stats; skill: string; full: boolean; replaces?: string; tested: number; current: (Support & { without: Stats })[]; options: (Support & { tier: number; lineage: boolean; family: string; str: number; dex: number; int: number; after: Stats })[] };
const SupportCard = ({ o, kind }: { o: Support; kind: string }) => <><header className="GEM"><b>{o.name}</b><span>{kind}</span></header>{o.lines.length > 0 && <ul>{o.lines.map((l, n) => <li key={n}>{l}</li>)}</ul>}{o.needs.length > 0 && <p className="warn">Not counted, because the build does not say yes to: {o.needs.join(" ")}</p>}<p className="dim">{o.description}</p></>;
function Supports({ build, goal }: { build: number; goal: Goal }) {
  const [lineage, setLineage] = useState(false), [replace, setReplace] = useState("");
  const { data, error } = useEngine<SupportRes>(build, { cmd: "supports", replace });
  if (!data) return <State error={error} />;
  const ranked = (Array.isArray(data.options) ? data.options : []).filter((o) => lineage || !o.lineage).map((o) => ({ ...o, ...change(o.after, data.before), when: catchOf(o.lines) ?? o.needs[0] })).filter((o) => score(o, goal) > 0.05).sort((a, b) => score(b, goal) - score(a, goal));
  // One row per gem: its best tier.
  const list = ranked.filter((o, n) => ranked.findIndex((x) => x.family === o.family) === n), always = list.filter((o) => !o.when).slice(0, 12), some = list.filter((o) => o.when).slice(0, 8);
  const now = Array.isArray(data.current) ? data.current : [], worth = (c: { without: Stats }) => pct(data.before.Damage, c.without.Damage), top = always[0];
  const Rows = ({ of }: { of: typeof list }) => <div className="opts">{of.map((o) => <div className="opt" key={o.name}>
      <Hover className="pic round" label={o.name} card={<SupportCard o={o} kind={o.lineage ? "Lineage support" : `Tier ${o.tier} support`} />}><Pic src={o.icon} name={o.name} size={34} /></Hover>
      <span className="what"><b>{o.name} {([["str", o.str, "Strength"], ["dex", o.dex, "Dexterity"], ["int", o.int, "Intelligence"]] as const).map(([g, v, l]) => v > 0 && <span key={g} title={l}><Glyph g={g} size={15} /><span className="sr">{l}</span></span>)}</b>{o.when && <small className="warn">{o.when}</small>}</span><Bar v={o.dmg} max={most(list, "dmg")} /><Bar v={o.ehp} max={most(list, "ehp")} />
      <AddToPlan title={`Get ${o.name} for ${data.skill}`} note={`Damage ${signed(o.dmg)} when tested${data.full ? `, replacing ${data.replaces}` : ""}.${o.when ? ` Only works in some situations: ${o.when}` : ""}`} /></div>)}</div>;
  return <div className="split"><div className="stack"><h2>{!top ? `Nothing always-on beats ${data.full ? data.replaces : "what you have"}` : data.full ? `Swap ${data.replaces} for ${top.name}` : `Add ${top.name} to ${data.skill}`}</h2>
    <label className="row small soft"><input type="checkbox" checked={lineage} onChange={(e) => setLineage(e.target.checked)} /> Include rare lineage supports</label>
    {always.length > 0 && <><Head /><Rows of={always} /></>}
    {some.length > 0 && <><h3>Only in some situations</h3><p className="small soft">The number assumes the situation is always true. Compare it with how you really play.</p><Rows of={some} /></>}</div>
    <section><h2>{data.skill} now</h2>{now.length ? <><p className="small soft">What each support adds. {data.full && "Pick the one to swap out."}</p><div className="opts now">{now.map((c) => <div className="opt" key={c.name}><Hover className="pic round" label={c.name} card={<SupportCard o={c} kind="Support" />}><Pic src={c.icon} name={c.name} size={34} /></Hover>
      <span className="what"><b>{c.name}</b>{c.needs[0] && <small className="warn">Not counted: {c.needs[0]}</small>}</span>{c.needs[0] && Math.abs(worth(c)) < 0.05 ? <span className="r dim">unknown</span> : <Bar v={worth(c)} max={Math.max(...now.map((x) => Math.abs(worth(x))))} />}
      {data.full && <button className="chip" aria-pressed={data.replaces === c.name} onClick={() => setReplace(c.name)}>Swap<span className="sr"> out {c.name}</span></button>}</div>)}</div></> : <p className="soft">This skill has no supports.</p>}
      <p className="small dim">{data.tested} supports tested, each at the best tier.</p></section></div>;
}

type PassiveRes = { before: Stats; options: { id: number; name: string; type: string; cost: number; stats: string[]; unread: boolean; path: { name: string; icon?: string }[]; icon?: string; after: Stats }[] };
function Passives({ build, goal }: { build: number; goal: Goal }) {
  const [dist, setDist] = useState(5);
  const { data, error } = useEngine<PassiveRes>(build, { cmd: "passives", maxDist: dist });
  const list = (data && Array.isArray(data.options) ? data.options : []).map((o) => { const c = change(o.after, data!.before); return { ...o, ...c, per: score(c, goal) / o.cost }; }).filter((o) => o.per > 0.02).sort((a, b) => b.per - a.per).slice(0, 15);
  return <div className="stack"><label className="row">Within <select value={dist} onChange={(e) => setDist(+e.target.value)}>{[2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n}>{n}</option>)}</select> points of your tree, best gain per point first</label>
    {!data ? <State error={error} /> : list.length ? <div className="opts"><Head />{list.map((o) => <div className="opt" key={o.id}>
      <Hover className={`pic ${o.type === "Keystone" ? "skill" : "round"}`} label={o.name} card={<><NodeCard n={o} kind={o.type} />{o.unread && <p className="warn">Part of this is not in the numbers.</p>}<p className="dim">The way there</p><ul className="runes">{o.path.map((p, n) => <li key={n}><Pic src={p.icon} name={p.name} size={22} />{p.name}</li>)}</ul></>}><Pic src={o.icon} name={o.name} size={34} /></Hover>
      <span className="what"><b>{o.name} <span className="small dim">{o.cost} point{o.cost > 1 && "s"}{o.type === "Keystone" && ", keystone"}</span>{o.unread && <span className="small warn"> partly counted</span>}</b><small>{o.stats.join(". ")}</small></span><Bar v={o.dmg} max={most(list, "dmg")} /><Bar v={o.ehp} max={most(list, "ehp")} />
      <AddToPlan title={`Take ${o.name}`} note={`${o.cost} points. Damage ${signed(o.dmg)}, effective hit points ${signed(o.ehp)}.`} /></div>)}</div> : <p className="soft">No measurable gain this close. Try a wider range.</p>}</div>;
}

const QUICK = ["+50 to maximum Life", "+30% to Fire Resistance", "+30% to Cold Resistance", "+30% to Lightning Resistance", "+15% to Chaos Resistance", "+20 to Dexterity", "+20 to Intelligence", "10% increased Attack Speed", "Adds 5 to 10 Physical Damage to Attacks"];
const SHOW: [string, string, Glyph][] = [["Damage", "Damage per second", "damage"], ["TotalEHP", "Effective hit points", "ehp"], ["Life", "Life", "life"], ["EnergyShield", "Energy Shield", "es"], ["Evasion", "Evasion", "evasion"], ["Armour", "Armour", "armour"], ["FireResist", "Fire resistance", "fire"], ["ColdResist", "Cold resistance", "cold"], ["LightningResist", "Lightning resistance", "lightning"], ["ChaosResist", "Chaos resistance", "chaos"], ["Mana", "Mana", "mana"], ["Str", "Strength", "str"], ["Dex", "Dexterity", "dex"], ["Int", "Intelligence", "int"], ["Spirit", "Spirit", "spirit"], ["EffectiveMovementSpeedMod", "Movement speed", "speed"]];
type ItemRes = { before: Stats; after: Stats; name: string; base: string; unread: string[]; level?: number };
/** The item as plain lines that are easy to match by hand. Tested to give the same numbers as the engine's own text. */
const editable = (i?: Item) => {
  if (!i?.name) return "Rarity: RARE\nNew item\nBase type name\n";
  const mods = i.mods ?? [], top = mods.filter((m) => m.kind && m.kind !== "explicit"), line = (m: Mod) => m.text + (m.kind === "rune" || m.kind === "enchant" ? ` (${m.kind})` : "");
  return [`Rarity: ${i.rarity}`, i.name, ...(i.rarity === "RARE" || i.rarity === "UNIQUE" ? [i.base ?? ""] : []), ...(i.raw ?? "").split("\n").filter((l) => /^(Quality|Sockets|Rune|Radius|Limited to):/.test(l)),
    `Implicits: ${top.length}`, ...top.map(line), ...mods.filter((m) => !top.includes(m)).map(line), ...(i.corrupted ? ["Corrupted"] : [])].join("\n");
};
function TryItem({ build, level, items }: { build: number; level: number; items: Item[] }) {
  const [slot, setSlot] = useState(items.find((i) => i.slot === "Ring 1") ? "Ring 1" : items[0]?.slot ?? "");
  const [raw, setRaw] = useState(() => editable(items.find((i) => i.slot === slot)));
  const [res, setRes] = useState<ItemRes | null>(null), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const c = res && change(res.after, res.before);
  const verdict = !res || !c ? "" : c.dmg > 0.5 && c.ehp > 0.5 ? "Better at both" : c.dmg < -0.5 && c.ehp < -0.5 ? "Worse at both" : Math.abs(c.dmg) <= 0.5 && Math.abs(c.ehp) <= 0.5 ? "About the same" : c.dmg > 0.5 && c.ehp >= -0.5 ? "More damage" : c.ehp > 0.5 && c.dmg >= -0.5 ? "Tankier" : c.dmg > 0 ? "A trade: more damage, less defence" : c.ehp > 0 ? "A trade: more defence, less damage" : "Worse";
  const short = res ? (["Str", "Dex", "Int"] as const).filter((a) => (res.after[`Req${a}`] ?? 0) > (res.after[a] ?? 0) && (res.before[`Req${a}`] ?? 0) <= (res.before[a] ?? 0)) : [];
  const pick = (to: string) => { if (to === slot) return; setSlot(to); setRaw(editable(items.find((i) => i.slot === to))); setRes(null); setError(""); };
  const worn = items.find((i) => i.slot === slot);
  return <div className="try"><section><h2>1. Pick a slot</h2><Doll items={items} picked={slot} onPick={pick} />{worn?.name && <details className="wear"><summary>What you wear now</summary><div className="card still"><ItemCard i={worn} /></div></details>}</section>
    <form className="stack" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setError(""); try { setRes(await call<ItemRes>("/api/engine", "POST", { build, cmd: "item", slot, raw })); } catch (x) { setRes(null); setError(message(x)); } setBusy(false); }}>
    <h2>2. Change it to the new item</h2><p className="small soft">Starts as the {worn?.name ?? "empty slot"} you wear. Match the lines to the item on your PS5, or paste one copied from a PC or a trade site.</p>
    <label className="field"><span className="sr">Item text</span><textarea rows={12} value={raw} onChange={(e) => setRaw(e.target.value)} spellCheck={false} /></label>
    <div className="chips" role="group" aria-label="Add a modifier">{QUICK.map((q) => <button type="button" key={q} className="chip" onClick={() => setRaw(raw.trimEnd() + "\n" + q)}>{q}</button>)}</div>
    <div><button className="btn main" disabled={busy}>{busy ? "Testing…" : "Test this item"}</button></div>{error && <p className="notice error" role="alert">{error}</p>}</form>
    <section aria-live="polite"><h2>3. {res && c ? verdict : "See the verdict"}</h2>{res && c ? <><p className="soft">{res.name} in {slot}</p>
      <table><tbody>{SHOW.map(([k, l, g]) => { const a = res.before[k] ?? 0, b = res.after[k] ?? 0; if (Math.abs(a - b) < 0.005) return null; const isPct = /Resist/.test(k), sp = k === "EffectiveMovementSpeedMod"; const f = (n: number) => sp ? `${Math.round(n * 100)}%` : whole(n) + (isPct ? "%" : "");
        return <tr key={k}><td><span className="with"><Glyph g={g} />{l}</span></td><td className="r">{f(a)} → {f(b)}</td><td className="r">{isPct ? <span className={b > a ? "good" : "bad"}>{b > a ? "+" : "−"}{Math.abs(b - a)}</span> : <Delta v={pct(b, a)} />}</td></tr>; })}</tbody></table>
      {(res.level ?? 0) > level && <p className="notice warn">Needs level {res.level}. You are level {level}.</p>}{short.length > 0 && <p className="notice warn">After this swap you no longer meet a {short.join(", ")} requirement.</p>}
      {Array.isArray(res.unread) && res.unread.length > 0 && <p className="notice">Not counted, because the engine cannot read it: {res.unread.join("; ")}</p>}</> : worn?.name ? <><p className="small soft">You wear this now:</p><div className="card still"><ItemCard i={worn} /></div></> : <p className="soft">Test the item to see what changes.</p>}</section></div>;
}
