import type { Gem, Item, Mod, Node } from "@/lib/types";
import { whole } from "@/lib/format";
import { Glyph } from "./glyph";
import { Hover } from "./hover";
import { Pic } from "./icon";

const HOW = { desecrated: "Desecrated", fractured: "Fractured", crafted: "Crafted", mutated: "Mutated" } as const;
function Mods({ list }: { list: Mod[] }) {
  return list.length ? <ul>{list.map((m, n) => <li key={n} className={m.how ?? m.kind}>{m.text}{m.how && <em> {HOW[m.how]}</em>}{m.unread && <em className="warn"> Not in the numbers</em>}</li>)}</ul> : null;
}
export function ItemCard({ i }: { i: Item }) {
  if (!i.name) return <p className="soft">{i.slot} is empty.</p>;
  const mods = i.mods ?? [], of = (...k: string[]) => mods.filter((m) => k.includes(m.kind ?? "explicit"));
  const w = i.weapon, a = i.armour ?? {}, need = i.needs ?? {};
  const totals = [w?.dps && [w.dps, "damage a second"], w?.physical && w.physical !== w.dps && [w.physical, "of it physical"], a.Armour && [a.Armour, "armour"], a.Evasion && [a.Evasion, "evasion"], a.EnergyShield && [a.EnergyShield, "energy shield"], a.Ward && [a.Ward, "runic ward"]].filter((x): x is [number, string] => !!x);
  const hand = [w?.speed && `${w.speed.toFixed(2)} attacks a second`, w?.crit && `${w.crit.toFixed(1)}% critical chance`, a.Block && `${a.Block}% block`].filter(Boolean).join(", ");
  const facts = [i.quality && `Quality ${i.quality}%`, i.level && `Needs level ${i.level}`].filter(Boolean).join(", ");
  return <><header className={i.rarity}><b>{i.name}</b>{i.base !== i.name && <span>{i.base}</span>}</header>
    {totals.length > 0 && <p className="totals">{totals.map(([n, l]) => <span key={l}><b>{whole(n)}</b> {l}</span>)}</p>}{hand && <p className="dim">{hand}</p>}
    {facts && <p className="dim with">{facts}{(["Str", "Dex", "Int"] as const).map((k) => (need[k] ?? 0) > 0 && <span className="with tightly" key={k}><Glyph g={k.toLowerCase() as Glyph} size={14} />{need[k]}</span>)}</p>}
    {!!i.runes?.length && <ul className="runes">{i.runes.map((r, n) => <li key={n}><Pic src={r.icon} name={r.name} size={22} />{r.name}</li>)}</ul>}
    <Mods list={of("enchant", "rune")} /><Mods list={of("implicit")} /><Mods list={of("explicit")} />{i.corrupted && <p className="bad">Corrupted</p>}</>;
}
export function GemCard({ g }: { g: Gem }) {
  return <><header className="GEM"><b>{g.name}</b><span>{g.support ? (g.lineage ? "Lineage support" : g.tier ? `Tier ${g.tier} support` : "Support") : `Level ${g.level}${g.quality ? `, quality ${g.quality}%` : ""}`}</span></header>
    {!!g.lines?.length && <ul>{g.lines.map((l, n) => <li key={n}>{l}</li>)}</ul>}{g.description && <p className={g.lines?.length ? "dim" : ""}>{g.description}</p>}{g.tags && <p className="dim">{g.tags}</p>}{!g.enabled && <p className="warn">Switched off</p>}{g.unknown && <p className="warn">Not in the engine's data, so not in the numbers</p>}</>;
}
export function NodeCard({ n, kind }: { n: Node; kind?: string }) {
  return <><header className="NODE"><b>{n.name}</b><span>{kind ?? n.ascendancy ?? ""}{n.count && n.count > 1 ? `, taken ${n.count} times` : ""}</span></header><ul>{n.stats.map((s, i) => <li key={i}>{s}</li>)}</ul></>;
}

/** One gem as a picture. Supports are smaller, round, and explain themselves on hover. */
export const GemPic = ({ g, size }: { g: Gem; size?: number }) => <Hover className={`pic ${g.support ? "round" : "skill"} ${g.enabled ? "" : "off"}`} label={g.name} card={<GemCard g={g} />}><Pic src={g.icon} name={g.name} size={size ?? (g.support ? 34 : 40)} /></Hover>;
export const NodeChip = ({ n, kind, tone }: { n: Node; kind?: string; tone?: "good" | "bad" }) => <Hover className={`node ${kind === "Keystone" ? "key" : ""} ${tone ?? ""}`} card={<NodeCard n={n} kind={kind} />}><Pic src={n.icon} name={n.name} size={30} /><span>{n.name}</span></Hover>;

// Where each slot sits, as in the game's own inventory: [column, row, width, height].
const PLACE: Record<string, [number, number, number, number]> = { "Weapon 1": [1, 1, 2, 4], "Weapon 2": [7, 1, 2, 4], Helmet: [4, 1, 2, 2], "Body Armour": [4, 3, 2, 3], Amulet: [6, 3, 1, 1], "Ring 1": [3, 4, 1, 1], "Ring 2": [6, 4, 1, 1], Gloves: [2, 5, 2, 2], Boots: [6, 5, 2, 2], Belt: [4, 6, 2, 1],
  "Flask 1": [2, 7, 1, 2], "Charm 1": [3, 7, 1, 1], "Charm 2": [4, 7, 1, 1], "Charm 3": [5, 7, 1, 1], "Flask 2": [7, 7, 1, 2] };
export const slotName = (s: string) => s.replace("Flask 1", "Life flask").replace("Flask 2", "Mana flask").replace(/^Jewel \d+$/, "Jewel").replace(/^Weapon 1/, "Main hand").replace(/^Weapon 2/, "Off hand").replace(/ Swap$/, ", second set");
export function Slot({ i, picked, onPick, small }: { i: Item; picked?: boolean; onPick?: () => void; small?: boolean }) {
  const p = small ? undefined : PLACE[i.slot], name = slotName(i.slot);
  return <Hover className={`slot ${i.rarity ?? "none"} ${small ? "small" : ""}`} pressed={onPick && !!picked} onPick={onPick} label={`${name}: ${i.name ?? "empty"}`} style={p && { gridColumn: `${p[0]} / span ${p[2]}`, gridRow: `${p[1]} / span ${p[3]}` }} card={<><p className="dim">{name}</p><ItemCard i={i} /></>}>
    {i.name ? <Pic src={i.icon} name={i.name} size={0} /> : <span className="empty">{small ? "–" : name}</span>}
    {!!i.runes?.length && !small && <span className="sockets" aria-hidden>{i.runes.map((r, n) => <Pic key={n} src={r.icon} name={r.name} size={18} />)}</span>}</Hover>;
}
/** The character's gear, laid out as in the game. */
export function Doll({ items, picked, onPick }: { items: Item[]; picked?: string; onPick?: (slot: string) => void }) {
  const main = items.filter((i) => PLACE[i.slot]), rest = items.filter((i) => !PLACE[i.slot]), jewels = rest.filter((i) => i.slot.startsWith("Jewel")), other = rest.filter((i) => !i.slot.startsWith("Jewel"));
  const row = (title: string, list: Item[]) => list.length > 0 && <div className="also"><span className="small dim">{title}</span>{list.map((i) => <Slot key={i.slot} i={i} small picked={picked === i.slot} onPick={onPick && (() => onPick(i.slot))} />)}</div>;
  return <div className="dollwrap"><div className="doll">{main.map((i) => <Slot key={i.slot} i={i} picked={picked === i.slot} onPick={onPick && (() => onPick(i.slot))} />)}</div><div className="row">{row("Jewels", jewels)}{row(other.every((i) => /Swap$/.test(i.slot)) ? "Set 2" : "Other", other)}</div></div>;
}
/** A row of worn pieces to choose one from. */
export const SlotPicker = ({ items, picked, onPick }: { items: Item[]; picked: string; onPick: (slot: string) => void }) => <div className="also" role="group" aria-label="Gear slot">{items.map((i) => <Slot key={i.slot} i={i} small picked={picked === i.slot} onPick={() => onPick(i.slot)} />)}</div>;
