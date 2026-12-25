"use client";
import { useState } from "react";
import { AddToPlan } from "@/components/actions";
import { Hover } from "@/components/hover";
import { Pic } from "@/components/icon";
import { Slot } from "@/components/pics";
import { bestRunes, score, type Goal, type RuneRow, type RunesView } from "@/lib/gear";
import { signed } from "@/lib/format";
import type { Item } from "@/lib/types";
import { Assumes, Bar, Head, inWords, Losses, most, State, useEngine } from "./parts";

const Card = ({ name, lines, limit }: { name: string; lines: string[]; limit?: number }) => <><header className="NODE"><b>{name}</b></header><ul>{lines.map((l, n) => <li key={n}>{l}</li>)}</ul>{limit && <p className="dim">A character can wear {limit} of these.</p>}</>;
const fate = (o: RuneRow) => (o.replaces === "None" ? "Uses an empty socket, so no rune is lost." : `Replaces ${o.replaces}, which is destroyed.`);

/** Every rune that fits, tried in the socket on this character, before the old one is destroyed for real. */
export function Runes({ build, goal, items, name }: { build: number; goal: Goal; items: Item[]; name: string }) {
  const { data, error } = useEngine<RunesView>(build, { cmd: "runes" }), [picked, setPicked] = useState("");
  if (!data) return <State error={error}>Trying every rune that fits in your sockets. This takes a few seconds.</State>;
  if (!data.slots.length) return <p className="soft">Nothing you wear has a socket.</p>;
  // A gain under 1% is not worth destroying a rune for.
  const ranked = (slot: string) => bestRunes(data.slots.find((s) => s.slot === slot)?.options ?? [], goal).filter((o) => score(o, goal) >= (o.replaces === "None" ? .05 : 1));
  const best = data.slots.flatMap((s) => ranked(s.slot).filter((o) => !o.when && !o.cost && !o.loses.length).slice(0, 1).map((o) => ({ ...o, slot: s.slot }))).sort((a, b) => score(b, goal) - score(a, goal))[0];
  const on = data.slots.find((s) => s.slot === picked) ?? data.slots.find((s) => s.slot === best?.slot) ?? data.slots[0], list = ranked(on.slot), always = list.filter((o) => !o.when).slice(0, 10), some = list.filter((o) => o.when).slice(0, 8), empty = on.runes.filter((r) => r.name === "None").length;
  const gainOf = (o: RuneRow) => [Math.abs(o.dmg) >= .05 && `${signed(o.dmg)} damage`, Math.abs(o.ehp) >= .05 && `${signed(o.ehp)} defence`].filter(Boolean).join(" and "), rows = (of: RuneRow[]) => of.map((o) => <div className="opt" key={o.name + o.replaces}><Hover className="pic round" label={o.name} card={<Card {...o} />}><Pic src={o.icon} name={o.name} size={34} /></Hover>
    <span className="what wrap"><b>{o.name}{o.price && <span className="small dim"> about {o.price}</span>}</b><small>{o.lines.join(". ")}</small>{o.replaces !== "None" && <small>{fate(o)}</small>}{o.cost && o.cost !== o.when && <small className="warn">Mind the cost: {o.cost}</small>}<Losses list={o.loses} /></span><Bar v={o.dmg} max={most(list, "dmg")} /><Bar v={o.ehp} max={most(list, "ehp")} />
    <AddToPlan title={`Put ${o.name} in the ${inWords(on.slot)}`} note={`For ${name}. ${gainOf(o)}. ${fate(o)}${o.when ? ` Only works in some situations: ${o.when}` : ""}${o.cost ? ` Mind the cost: ${o.cost}.` : ""}`} /></div>);
  return <><h2>{best ? <>Best single change: {best.name} in your {inWords(best.slot)}, for {gainOf(best)}. {best.replaces === "None" ? "It uses an empty socket" : `The ${best.replaces} there is destroyed`}</> : "No rune that always works beats what you have"}</h2>
    <div className="row"><p className="small soft">Each number is one change. A rune can never be moved, so skip pieces you will replace soon.</p><Assumes list={data.assumes} /></div>
    <div className="also" role="group" aria-label="Piece with sockets">{data.slots.map((s) => <Slot key={s.slot} i={items.find((i) => i.slot === s.slot) ?? { slot: s.slot }} small picked={s === on} onPick={() => setPicked(s.slot)} />)}</div>
    <div className="split"><section className="stack"><h2>Better for your {inWords(on.slot)}</h2>{empty > 0 && <p className="small soft">It has {empty} empty socket{empty > 1 && "s"}. Unless a line says otherwise, the rune goes there and no other rune is lost.</p>}{always.length ? <div className="opts"><Head />{rows(always)}</div> : <p className="soft">{on.runes.every((r) => r.bound) ? "The runes in it are bound to the socket and can never be changed." : "Nothing that always works gives at least 1% more. Keep what is in it."}</p>}
      {some.length > 0 && <><h3>Only in some situations</h3><p className="small soft">These numbers assume the situation is always true. Compare that with how you really play.</p><div className="opts">{rows(some)}</div></>}</section>
      <section><h2>In it now</h2><p className="small soft">What each one adds now.</p><div className="opts runes-now">{on.runes.map((r, n) => <div className="opt" key={n}>{r.name === "None" ? <span className="nopic" style={{ width: 34, height: 34 }}>–</span> : <Hover className="pic round" label={r.name} card={<Card {...r} />}><Pic src={r.icon} name={r.name} size={34} /></Hover>}
        <span className="what wrap"><b>{r.name === "None" ? "Empty socket" : r.name}</b><small>{r.lines.join(". ")}</small>{r.bound && <small className="warn">Bound to the socket. It can never be changed.</small>}</span>{r.dmg !== undefined && <span className="small r">{[r.dmg, r.ehp ?? 0].map((v, i) => Math.abs(v) >= .05 && <span key={i} className="block">{signed(v)} {i ? "defence" : "damage"}</span>)}{Math.abs(r.dmg) < .05 && Math.abs(r.ehp ?? 0) < .05 && <span className="dim">too little to measure</span>}</span>}</div>)}</div></section></div></>;
}
