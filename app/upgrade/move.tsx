"use client";
import { useState } from "react";
import { AddToPlan } from "@/components/actions";
import { call, message } from "@/components/client";
import { Hover } from "@/components/hover";
import { Pic } from "@/components/icon";
import { NodeCard } from "@/components/pics";
import { change, loses, refundGold, type Goal, type MovedNode, type RespecAnswer } from "@/lib/gear";
import { pct, signed, whole } from "@/lib/format";
import { newJob, Working } from "@/components/working";
import { Assumes } from "./parts";

const AIM: Record<Goal, string> = { both: "damage and defence", damage: "damage", defence: "defence" };
const OTHER: [string, string][] = [["Life", "Life"], ["EnergyShield", "Energy Shield"], ["Ward", "Runic Ward"], ["Mana", "Mana"], ["ManaRegenRecovery", "Mana regeneration"], ["Evasion", "Evasion"], ["Armour", "Armour"], ["EnergyShieldRecharge", "Energy Shield recharge"], ["StunThreshold", "Stun threshold"], ["AilmentThreshold", "Ailment threshold"], ["PhysicalMaximumHitTaken", "Largest physical hit you survive"], ["FireMaximumHitTaken", "Largest fire hit you survive"], ["ColdMaximumHitTaken", "Largest cold hit you survive"], ["LightningMaximumHitTaken", "Largest lightning hit you survive"], ["ChaosMaximumHitTaken", "Largest chaos hit you survive"], ["Speed", "Attack or cast speed"], ["CritChance", "Critical hit chance"], ["CritMultiplier", "Critical damage"], ["HitChance", "Chance to hit"], ["LifeRegenRecovery", "Life regeneration"], ["PhysicalDamageReduction", "Physical damage reduction"], ["AreaOfEffectRadius", "Area of effect"], ["Str", "Strength"], ["Dex", "Dexterity"], ["Int", "Intelligence"]];
const Step = ({ n }: { n: MovedNode }) => <li><Hover className="node" card={<NodeCard n={n} kind={n.type === "Normal" ? "Passive" : n.type} />}><Pic src={n.icon} name={n.name} size={30} /><span>{n.choice ? `${n.name}: choose this attribute` : n.name}{n.near && <span className="small dim"> near {n.near}</span>}<small className="soft">{n.stats.join(". ")}</small>{n.set && <small className="warn">Weapon set {n.set}</small>}</span></Hover></li>;
const Kept = ({ title, list }: { title: string; list: MovedNode[] }) => list.length ? <p className="small soft"><b>{title}</b> {[...new Set(list.map((n) => n.name))].join(", ")}.</p> : null;

/** Which points to move and where to. The search is started by hand, because it keeps the engine busy for several seconds. */
export function Move({ build, goal, name }: { build: number; goal: Goal; name: string }) {
  const [points, setPoints] = useState(5), [busy, setBusy] = useState(""), [error, setError] = useState(""), [got, setGot] = useState<{ points: number; goal: Goal; r: RespecAnswer } | null>(null);
  const find = async () => { const job = newJob(); setBusy(job); setError(""); const want = { points, goal }; try { setGot({ ...want, r: await call<RespecAnswer>("/api/engine", "POST", { build, cmd: "respec", ...want }, job) }); } catch (e) { setError(message(e)); } setBusy(""); };
  const stale = got && (got.points !== points || got.goal !== goal);
  return <div className="stack"><div className="row"><label className="row">Move up to <select value={points} onChange={(e) => setPoints(+e.target.value)}>{[3, 5, 10, 15].map((n) => <option key={n}>{n}</option>)}</select> points for {AIM[goal]}</label><button type="button" className="btn main" disabled={!!busy} onClick={find}>{busy ? "Searching…" : "Find the best move"}</button></div>
    <p className="small soft">{goal === "both" ? "The plan never lowers damage or defence." : `The plan may cost up to 2% ${goal === "damage" ? "defence" : "damage"}.`} It never lowers a resistance or movement speed, and never leaves you short of an attribute, Spirit or mana.</p>
    {busy && <Working job={busy}>Trying ways to move {points} points. It stops when nothing better turns up, or when the bar is full, after about 15 seconds of searching.</Working>}
    <div aria-live="polite" className="stack">{error && <p className="notice error" role="alert">{error}</p>}
      {got && !busy && <>{stale && <p className="small warn">This result is for {got.points} points and {AIM[got.goal]}.</p>}<Result {...got} name={name} /></>}</div></div>;
}

function Result({ r, points, goal, name }: { r: RespecAnswer; points: number; goal: Goal; name: string }) {
  const left = <details><summary>Points that were left alone</summary><div className="stack tight"><Kept title="They matter in situations that are switched off:" list={r.kept.waiting} /><Kept title="We can not measure what they do:" list={[...r.kept.quiet, ...r.kept.unread]} /><p className="small soft">Keystones, ascendancy passives, sockets with a jewel{r.sets ? ", points for one weapon set" : ""} and everything they need to stay connected are left alone too.</p></div></details>;
  if (!r.after || !r.take?.length || !r.refund) return <><h2>No better way found to move {points} points</h2><p className="soft">Your tree is already well spent for {AIM[goal]}, as far as the numbers can tell.{!r.complete && " The search ran out of time, so there may still be one."}</p>{left}</>;
  const c = change(r.after, r.before), n = r.refund.length, gold = refundGold(r.level, n), shown = (v: number) => Math.abs(v) < .05 ? "unchanged" : signed(v);
  const other = OTHER.map(([k, l]) => ({ l, a: r.before[k] ?? 0, b: r.after![k] ?? 0 })).filter(({ a, b }) => a && Math.abs(pct(b, a)) >= .5), worse = other.filter((o) => o.b < o.a), better = other.filter((o) => o.b > o.a), lost = loses(r.before, r.after), Line = ({ o }: { o: (typeof other)[number] }) => <li><span>{o.l}</span><span className="num">{whole(o.a)} → {whole(o.b)}</span><span className={`num ${o.b < o.a ? "bad" : "good"}`}>{signed(pct(o.b, o.a))}</span></li>;
  const unseen = [...new Set(r.refund.flatMap((x) => x.stats).filter((s) => /\bon kill|recoup|leech|\bper enemy killed/i.test(s)))];
  const text = (l: MovedNode[]) => l.map((x, i) => `${i + 1}. ${x.name}${x.near ? `, near ${x.near}` : ""}`).join("\n");
  return <><h2>Moving {n} point{n > 1 && "s"}: damage {shown(c.dmg)}, defence {shown(c.ehp)}, for about {whole(gold)} gold</h2>
    <p className="small soft">Measured for {r.skill} only. The gain needs every step, so have all the gold before you start. The gold is an estimate from your level. {r.complete ? "This is the best we found; a better one may exist." : "The search ran out of time, so a better one may exist."} {whole(r.tested)} ways tried.</p><Assumes list={r.assumes} />{r.sets && <p className="small soft">You use a second weapon set. Its own damage and defence were checked too, but not other skills you use with it.</p>}
    <div className="split even moves"><section><h2>1. Refund these, in this order</h2><p className="small soft">At the Hooded One.</p><ol>{r.refund.map((x) => <Step key={x.id} n={x} />)}</ol></section><section><h2>2. Then take these, in this order</h2><p className="small soft">Search your passive tree for the names. Small ones share names, so go by the notable they are near.</p><ol>{r.take.map((x) => <Step key={x.id} n={x} />)}</ol></section></div>
    {r.take.length < n && <p className="small soft">This leaves {n - r.take.length} point{n - r.take.length > 1 && "s"} for you to spend.</p>}
    {(worse.length > 0 || lost.length > 0) && <><h3>What gets lower</h3><ul className="diffs">{worse.map((o) => <Line key={o.l} o={o} />)}</ul></>}{unseen.length > 0 && <p className="small warn">You also give up, and no number here shows it: {unseen.join("; ")}.</p>}{better.length > 0 && <details><summary>{better.length} other number{better.length > 1 && "s"} go{better.length === 1 && "es"} up</summary><ul className="diffs">{better.map((o) => <Line key={o.l} o={o} />)}</ul></details>}
    <div><AddToPlan title={`Move ${n} passive point${n > 1 ? "s" : ""} on ${name} for ${AIM[goal]}`} note={`For ${name}. Damage ${shown(c.dmg)}, defence ${shown(c.ehp)}, about ${whole(gold)} gold.\nRefund:\n${text(r.refund)}\nThen take:\n${text(r.take)}`} /></div>{left}</>;
}
