"use client";
import { useState } from "react";
import { AddToPlan } from "@/components/actions";
import { call, message } from "@/components/client";
import { Glyph, glyphFor } from "@/components/glyph";
import { Hover } from "@/components/hover";
import { Slot, slotName } from "@/components/pics";
import { change, score, type GearView, type Goal, type Piece, type Verdict } from "@/lib/gear";
import { signed } from "@/lib/format";
import type { TradeView } from "@/lib/trade";
import type { Item, Stats } from "@/lib/types";
import { newJob, Working } from "@/components/working";
import { Assumes, Bar, Head, inWords, Losses, most, State, useEngine } from "./parts";

const WORD: Record<Verdict, string> = { first: "Replace first", improve: "Can improve", keep: "Keep", judge: "Judge yourself" };
const WHY = { unique: "A unique can carry a build in ways these numbers miss, so there is no verdict here.", unread: "Part of this item is not counted, so there is no fair verdict.", damage: "The engine sees no damage for the main skill, so a weapon can not be judged. Choose another main skill on Overview.", untested: "There was no time to test this one. Open the page again in a moment." };
const SHORT = { unique: "unique", unread: "not all of it is counted", damage: "no damage to compare", untested: "not tested yet" };
const gains = (p: { dmg: number; ehp: number }) => [p.dmg, p.ehp].map((v, i) => Math.abs(v) >= .5 && `${signed(v, 0)} ${i ? "defence" : "damage"}`).filter(Boolean).join(" and ") || "almost nothing";

/** Which worn piece to replace first, what each of its modifiers does, and what to look for instead. */
export function Gear({ build, goal, items, name }: { build: number; goal: Goal; items: Item[]; name: string }) {
  const { data, wait } = useEngine<GearView>(build, { cmd: "gear", goal }), [slot, setSlot] = useState("");
  if (!data) return <State {...wait}>Comparing each piece you wear with a good rare.</State>;
  if (!data.pieces.length) return <p className="soft">This build wears nothing that can be compared.</p>;
  const first = data.pieces.find((p) => p.verdict === "first"), next = data.pieces.find((p) => p.verdict === "improve"), top = first ?? next, on = data.pieces.find((p) => p.slot === slot) ?? data.pieces[0], item = (s: string): Item => items.find((i) => i.slot === s) ?? { slot: s };
  return <><h2>{top ? `${first ? "Replace your" : "Nothing is urgent. The most to gain is in your"} ${inWords(top.slot)}${first ? " first" : ""}: a good rare would give about ${gains(top)}` : "Your gear holds up: a good rare would not beat any piece you wear"}</h2>
    <div className="row"><p className="small soft">The gains do not add up: fix one piece, then look again.</p><Hover className="chip assumes" card={<p>The same base with four useful modifiers that work well together, each one tier below the best you can wear, and with the quality and runes you have now.</p>}>What is a good rare?</Hover><Assumes list={data.assumes} /></div>
    <div className="split pieces"><div className="opts" role="group" aria-label="Gear, easiest to improve first"><div className="opt piece head" aria-hidden><span /><span /><span>Damage</span><span>Defence</span></div>{data.pieces.map((p) => <div className={`opt piece ${p === on ? "on" : ""}`} key={p.slot}>
        <Slot i={item(p.slot)} small /><button type="button" className="what link-row" aria-pressed={p === on} onClick={() => { setSlot(p.slot); if (matchMedia("(max-width: 960px)").matches) requestAnimationFrame(() => document.getElementById("piece")?.scrollIntoView({ block: "start" })); }}><b>{slotName(p.slot)}</b><small className={`v-${p.verdict}`}>{WORD[p.verdict]}</small></button>
        {p.verdict === "judge" || p.verdict === "keep" ? <span className="dim small r wide2">{p.verdict === "keep" ? "a good rare is no better" : SHORT[p.why ?? "unread"]}</span> : <><Bar v={p.dmg} max={most(data.pieces.filter((x) => x.verdict !== "judge"), "dmg")} /><Bar v={p.ehp} max={most(data.pieces.filter((x) => x.verdict !== "judge"), "ehp")} /></>}</div>)}</div>
      <Detail key={`${on.slot}:${goal}`} p={on} item={item(on.slot)} build={build} goal={goal} name={name} /></div></>;
}

function Detail({ p, item, build, goal, name }: { p: Piece; item: Item; build: number; goal: Goal; name: string }) {
  const lines = p.lines.filter((l) => !l.unread), unread = p.lines.filter((l) => l.unread), known = lines.map((l) => ({ dmg: l.dmg ?? 0, ehp: l.ehp ?? 0 }));
  return <section className="stack" id="piece"><h2 className={item.rarity}>{item.name}</h2>
    {p.verdict === "judge" ? <p className="soft">{WHY[p.why ?? "unread"]}</p>
      : p.verdict === "keep" ? <p className="soft">A good rare on this base would not be better for this goal.</p>
      : <div className="stack tight"><p>A good rare would give {gains(p)}, for example with {p.find.join("; ")}.</p>{p.loses.length > 0 && <p><Losses list={p.loses} lead="Replace it only if the new one keeps, or you find elsewhere:" /></p>}</div>}
    {lines.length > 0 && <><h3>What each modifier does for you</h3><div className="opts two mods"><div><Head />{lines.map((l, n) => <div className="opt" key={n}><Glyph g={glyphFor(l.text)} size={20} /><span className="what wrap"><span>{l.text}</span>{l.tier && <Hover className="dim small tierline" card={<><p>Tier 1 is the strongest. This modifier is tier {l.tier.tier}: {l.tier.range}.</p><p className="dim">The strongest one your level can wear is tier {l.tier.best}.</p></>}>Tier {l.tier.tier} (best for you: tier {l.tier.best})</Hover>}</span><Bar v={l.dmg ?? 0} max={most(known, "dmg")} /><Bar v={l.ehp ?? 0} max={most(known, "ehp")} /></div>)}</div></div></>}
    {unread.length > 0 && <p className="small soft">Not counted: {unread.map((l) => l.text).join("; ")}.</p>}
    <Trade build={build} p={p} item={item} goal={goal} name={name} /><Wanted build={build} slot={p.slot} goal={goal} /></section>;
}

/** The search itself takes a moment to work out, so it is only made when asked for. */
function Trade({ build, p, item, goal, name }: { build: number; p: Piece; item: Item; goal: Goal; name: string }) {
  const [state, set] = useState<{ goal?: Goal; t?: TradeView; busy?: string; error?: string }>({}), t = state.goal === goal ? state.t : undefined, slot = p.slot, wish = p.find;
  const add = wish.length > 0 && <AddToPlan title={`Look for a better ${inWords(slot)} on ${name}`} note={`For ${name}. About ${gains(p)}. Look for: ${wish.join("; ")}.${p.loses.length ? ` Keep or replace: ${p.loses.join(", ")}.` : ""}`} />;
  return <div className="stack tight tradebox"><h3>Look for a better one</h3>
    {wish.length > 0 && <><p className="small"><b>On PS5,</b> search the in-game market for {item.base ? `a ${item.base} or a similar base` : "this kind of item"} you can wear, with two or more of these at about this strength:</p><ul className="small asks">{wish.map((m) => <li key={m}>{m}</li>)}</ul></>}
    {t ? <><div className="row"><a className="btn main" href={t.url} target="_blank" rel="noreferrer">Open on the trade site</a>{add}</div><p className="small soft">Sign in there first, or it refuses the search. It lists instant buyouts in {t.league}, scored for this build. Sort by that score if it is not sorted already. Test an item under Try an item before you buy it.{wish.length === 0 && ` It looks for: ${t.mods.join("; ")}. The # stands for any number.`}</p></>
      : <div className="row"><button type="button" className="btn" disabled={!!state.busy} onClick={async () => { const job = newJob(); set({ busy: job }); try { set({ goal, t: await call<TradeView>("/api/engine", "POST", { build, cmd: "trade", slot, goal }, job) }); } catch (e) { set({ error: message(e) }); } }}>{state.busy ? "Preparing the search…" : "Prepare a trade site search"}</button>{add}</div>}{state.busy && <Working job={state.busy} />}{state.error && <p className="notice error" role="alert">{state.error}</p>}</div>;
}

function Wanted({ build, slot, goal }: { build: number; slot: string; goal: Goal }) {
  const { data, wait } = useEngine<{ before: Stats; name: string; rows: { line: string; after: Stats }[] }>(build, { cmd: "weights", slot });
  if (!data) return <State {...wait}>Testing every modifier this base can have…</State>;
  const rows = (Array.isArray(data.rows) ? data.rows : []).map((r) => ({ ...r, ...change(r.after, data.before) })).filter((r) => score(r, goal) > .05).sort((a, b) => score(b, goal) - score(a, goal)), row = (r: (typeof rows)[number]) => <div className="opt" key={r.line}><Glyph g={glyphFor(r.line)} size={20} /><span>{r.line}</span><Bar v={r.dmg} max={most(rows, "dmg")} /><Bar v={r.ehp} max={most(rows, "ehp")} /></div>;
  if (!rows.length) return <p className="soft">No modifier on this base changes damage or defence for this goal.</p>;
  return <><h3>Best modifiers to look for</h3><p className="small soft">What each one would add on top of what you wear, one at a time.</p><div className="opts two mods"><div><Head />{rows.slice(0, 8).map(row)}{rows.length > 8 && <details><summary>{rows.length - 8} more</summary>{rows.slice(8).map(row)}</details>}</div></div></>;
}
