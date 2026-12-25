import type { Check } from "@/lib/checks";
import { ELEMENTS } from "@/lib/checks";
import { short, whole } from "@/lib/format";
import type { Stats, Summary } from "@/lib/types";
import Link from "next/link";
import { AddToPlan } from "./actions";
import { Glyph } from "./glyph";
import { Hover } from "./hover";

const LEVEL = { bad: ["Fix", "bad"], warn: ["Improve", "warn"], note: ["Note", "soft"] } as const;
/** What to do stays visible; why is one hover away. */
export function Fixes({ list }: { list: Check[] }) {
  return <div className="rows">{list.map((c) => <div className="line" key={c.title}>
    <Glyph g={c.glyph} size={22} />
    <div><Hover className="text" card={<><header className="NODE"><b>{c.title}</b></header><p>{c.why}</p><p>{c.fix}</p></>}><b>{c.title}</b></Hover> <span className={`small ${LEVEL[c.level][1]}`}>{LEVEL[c.level][0]}</span>
      <p className="small soft">{c.fix}{c.term && <> <Link href={`/glossary?q=${encodeURIComponent(c.term)}`}>What this means</Link></>}</p></div>
    <AddToPlan title={c.title} note={c.fix} /></div>)}</div>;
}
/** Resistance and the largest hit survived, one row per damage type. */
const HIT: Record<string, string> = { None: "a normal monster", Boss: "a boss", Pinnacle: "a pinnacle boss", Uber: "an uber boss" };
export function Defences({ s, enemy }: { s: Stats; enemy: string }) {
  const hits = (["Physical", ...ELEMENTS, "Chaos"] as const).map((t) => ({ t, hit: s[`${t}MaximumHitTaken`], res: t === "Physical" ? undefined : s[`${t}Resist`] ?? 0, cap: s[`${t}ResistMax`] ?? 75, over: s[`${t}ResistOverCap`] ?? 0 }));
  const low = Math.min(...hits.map((h) => h.hit ?? Infinity));
  return <table className="defences"><caption className="sr">Resistance and the biggest single hit you survive, per damage type</caption><thead><tr><th>Type</th><th>Resistance</th><th className="r">Biggest hit</th></tr></thead><tbody>{hits.map(({ t, hit, res, cap, over }) => <tr key={t}>
    <td><span className="with"><Glyph g={t.toLowerCase() as Glyph} />{t}</span></td>
    <td>{res === undefined ? <span className="with"><span className="track"><i style={{ width: `${Math.round(s.PhysicalDamageReduction ?? 0)}%`, background: "var(--physical)" }} /></span>{Math.round(s.PhysicalDamageReduction ?? 0)}% <span className="dim small">vs {({ None: "monster", Boss: "boss", Pinnacle: "pinnacle", Uber: "uber" } as Record<string, string>)[enemy] ?? "enemy"}</span></span> : <span className="with"><span className="track"><i style={{ width: `${Math.max(0, Math.min(100, (res / cap) * 100))}%`, background: `var(--${t.toLowerCase()})` }} /></span><span className={res < 0 ? "bad" : ""}>{res}%</span><span className="dim small nowrap">{over > 0 ? `+${over}` : res < cap ? `of ${cap}%` : ""}</span></span>}</td>
    <td className="r">{hit === undefined ? "Immune" : hit === low ? <span className="warn">{whole(hit)}<span className="sr"> (weakest)</span></span> : whole(hit)}</td></tr>)}</tbody></table>;
}
type Fact = { g: Glyph; label: string; value: string; note?: string };
export function facts(b: Summary): Fact[] {
  const s = b.stats, main = b.skills.find((k) => k.index === b.mainGroup)?.name;
  return ([
    { g: "damage", label: `${main ?? "Main skill"} damage a second`, value: short(s.Damage), note: `Hits and damage over time together, against the enemy chosen above.` },
    { g: "ehp", label: "Effective hit points", value: short(s.TotalEHP), note: "The damage you absorb on average before dying, after resistances, armour, evasion and block." },
    { g: "life", label: "Life", value: whole(s.Life) }, { g: "es", label: "Energy Shield", value: whole(s.EnergyShield) },
    { g: "evasion", label: "Evasion", value: short(s.Evasion), note: `${Math.round(s.EvadeChance ?? 0)}% chance to evade, ${Math.round(s.DeflectChance ?? 0)}% chance to deflect.` }, { g: "armour", label: "Armour", value: short(s.Armour), note: `${Math.round(s.PhysicalDamageReduction ?? 0)}% less physical damage from a typical hit by ${HIT[b.enemy] ?? "the enemy chosen above"}. Armour stops less of a bigger hit, so the character screen in the game shows a higher number, for a smaller hit.` },
    { g: "mana", label: "Mana", value: whole(s.Mana), note: `${whole(s.ManaRegenRecovery)} regenerated a second.` }, { g: "spirit", label: "Spirit", value: whole(s.Spirit), note: (s.SpiritUnreserved ?? 0) < 0 ? `Path of Building counts ${whole(-(s.SpiritUnreserved ?? 0))} more reserved than you have. The game would not allow that, so the engine is missing something that lowers a cost, or counts a skill you do not have on.` : `${whole(s.SpiritUnreserved)} not used.` },
    { g: "crit", label: "Critical chance", value: `${Math.round(s.CritChance ?? 0)}%`, note: `Critical hits deal ${(s.CritMultiplier ?? 1).toFixed(2)} times the damage.` }, { g: "speed", label: "Movement speed", value: `${Math.round((s.EffectiveMovementSpeedMod ?? 1) * 100)}%` },
  ] as (Fact & { value: string })[]).filter((f) => f.value !== "0" && f.value !== "0%");
}
export function Facts({ b }: { b: Summary }) {
  return <div className="strip">{facts(b).map((f) => { const inner = <><Glyph g={f.g} size={20} /><span><b>{f.value}</b><small>{f.label}</small></span></>;
    return f.note ? <Hover key={f.label} className="fact" card={<><header className="NODE"><b>{f.label}</b></header><p>{f.note}</p></>}>{inner}</Hover> : <div key={f.label} className="fact">{inner}</div>; })}</div>;
}
