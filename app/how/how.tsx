"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AddToPlan } from "@/components/actions";
import { call, message } from "@/components/client";
import { Glyph, glyphFor } from "@/components/glyph";
import { Hover } from "@/components/hover";
import { Pic } from "@/components/icon";
import { newJob, Working } from "@/components/working";
import { whole } from "@/lib/format";
import type { Group, NumberPart, TextPart, View } from "@/lib/howview";

const FOE: Record<string, string> = { None: "a normal monster", Boss: "a boss", Pinnacle: "a pinnacle boss", Uber: "an uber pinnacle boss" };
function useHow<T>(build: number, of: string, part: "text" | "numbers", skip = false) {
  const [state, set] = useState<{ key: string; data?: T; error?: string }>({ key: "" }), [job, setJob] = useState(""), key = `${build}:${of}`;
  useEffect(() => { if (skip) return; let on = true; const id = newJob(); setJob(id); call<T>("/api/how", "POST", { build, of, part }, id).then((data) => on && set({ key, data }), (e) => on && set({ key, error: message(e) })); return () => { on = false; }; }, [build, of, part, key, skip]);
  return { data: state.key === key ? state.data : undefined, last: state.data, error: state.key === key ? state.error : undefined, job };
}
const few = (n: number) => (n >= 100 ? whole(n) : n.toFixed(1).replace(/\.0$/, ""));

function Card({ v }: { v: View }) {
  return <><header className={v.kind === "passive" ? "NODE" : v.kind === "skill" || v.kind === "support" ? "GEM" : v.kind === "unique" ? "UNIQUE" : ""}><b>{v.name}</b><span>{v.place}{v.also ? `, ${v.also} like this` : ""}</span></header>
    {v.lines.length > 0 && <ul>{v.lines.map((l, n) => <li key={n} className={l === v.line ? "hit" : ""}>{l}</li>)}</ul>}
    {v.desc && <p className={v.lines.length ? "dim" : ""}>{v.desc}</p>}{!v.lines.includes(v.line) && !v.desc?.includes(v.line) && v.line && v.lines.length === 0 && <p>{v.line}</p>}{v.note && <p className="warn">{v.note}</p>}</>;
}
const Face = ({ v, size = 32 }: { v: View; size?: number }) => v.icon ? <Pic src={v.icon} name={v.name} size={size} /> : v.kind === "affix" ? <span className="nopic" style={{ width: size, height: size }}><Glyph g={glyphFor(v.line)} size={size * 0.6} /></span> : <Pic name={v.name} size={size} />;

/** One contributor. Solid frame: in the build. Dashed: not used. */
function Line({ v, max, unit = "", href, plan, sign = "" }: { v: View; max?: number; unit?: string; href?: string; plan?: string; sign?: string }) {
  return <div className={`feed ${plan ? "idle" : ""}`}><Hover className={`face k-${v.kind}`} label={v.name} card={<Card v={v} />}><Face v={v} /></Hover>
    <span className="what"><b>{href ? <Link href={href} scroll={false}>{v.name}</Link> : v.name}{v.also ? <span className="dim"> ×{v.also}</span> : null}<span className="dim at">{v.place}</span></b><small title={v.line}>{v.line}</small>{v.note && <small className="warn">{v.note}</small>}</span>
    {v.value !== undefined && max !== undefined ? <span className="gain"><i style={{ width: `${Math.min(100, (v.value / (max || 1)) * 100)}%` }} />{sign}{few(v.value)}{unit === "%" ? unit : ""}</span> : <span />}
    {plan ? <AddToPlan title={v.kind === "affix" ? v.line : v.name} note={`${plan}: ${v.line}`} /> : null}</div>;
}
function Lines({ rows, first = 6, ...p }: { rows: View[]; first?: number; max?: number; unit?: string; plan?: string; to?: (k?: string) => string | undefined; sign?: string }) {
  const { to, ...rest } = p, draw = (v: View, n: number) => <Line key={n} v={v} href={to?.(v.link)} {...rest} />;
  return <>{rows.slice(0, first).map(draw)}{rows.length > first && <details><summary>{rows.length - first} more</summary>{rows.slice(first).map((v, n) => draw(v, n + first))}</details>}</>;
}
function Groups({ groups, name, to, self }: { groups: Group[]; name: string; self?: string; to: (k?: string) => string | undefined }) {
  const could = groups.some((x) => x.could.length);
  return <div className="feeds">{could && <div className="pair top-pair" aria-hidden><b>In your build</b><b>Not used</b></div>}{groups.map((x) => { const max = Math.max(...x.have.map((v) => v.value ?? 0)), max2 = Math.max(...x.could.map((v) => v.value ?? 0)); return <section key={x.title}><h3>{x.title}</h3><div className={could ? "pair" : ""}>
    <div>{x.have.length ? <Lines rows={x.have} max={x.have[0].value === undefined ? undefined : max} unit={x.unit} to={to} /> : <p className="soft small">{self && x.title.startsWith("Gives") ? `Nothing besides ${self} itself.` : "Nothing in your build."}</p>}</div>
    {could && <div>{x.could.length ? <Lines rows={x.could} first={5} max={x.could[0].value === undefined ? undefined : max2} unit={x.unit} sign="+" plan={name} /> : <p className="soft small">{["Works", "Spend", "Gets "].some((s) => x.title.startsWith(s)) ? "" : "Nothing found within reach."}</p>}{x.more ? <p className="dim small">and {x.more} more that are further away or rarer</p> : null}</div>}</div></section>; })}</div>;
}

export function How({ build, of, enemy }: { build: number; of: string; enemy: string }) {
  const { data: d, last, error, job } = useHow<TextPart>(build, of, "text"), strip = d ?? last;
  const numbers = !d || d.subject.kind !== "loop", { data: n, error: lost, job: job2 } = useHow<NumberPart>(build, d?.subject.key ?? of, "numbers", !d || !numbers);
  const to = (key?: string) => (key && strip && [...strip.skills, ...strip.resources].some((x) => x.key === key) ? `/how?b=${build}&of=${key}` : undefined), at = d?.subject.key ?? of;
  if (error) return <p className="notice error" role="alert">{error}</p>;
  if (!strip) return <Working job={job}>Reading your build…</Working>;
  return <div className="stack how">
    <nav className="subjects" aria-label="What to explain"><div>{strip.skills.map((s) => <Link key={s.key} href={to(s.key)!} scroll={false} aria-current={s.key === at ? "true" : undefined} title={s.name}><Pic src={s.icon} name={s.name} size={38} /><span>{s.name}</span></Link>)}</div>
      <div className="chips">{strip.resources.map((r) => <Link key={r.key} className="chip" href={to(r.key)!} scroll={false} aria-current={r.key === at ? "true" : undefined}>{r.name}</Link>)}</div></nav>
    {!d ? <Working job={job}>Reading what the game says…</Working> : <>
      {d.subject.missing && <p className="notice">That skill is not in this build, so here is your main skill.</p>}
      <header className="subject">{d.subject.icon && <Pic src={d.subject.icon} name={d.subject.name} size={52} />}<div><h2>{d.subject.name}</h2>{d.subject.desc && <p className="soft">{d.subject.desc}</p>}{d.subject.rule && <p className="soft pre">{d.subject.rule.split("\n\n")[0]}</p>}
        {!!d.subject.user?.length && <p className="with small">Used by {d.subject.user.map((u) => <Link key={u.key} className="with" href={to(u.key) ?? `/how?b=${build}`} scroll={false}><Pic src={u.icon} name={u.name} size={24} />{u.name}</Link>)}</p>}</div></header>
      {d.steps.length > 0 && <Steps steps={d.steps} to={to} />}
      {d.loops.map((l) => <section key={l.key} className="stack tight"><div className="section-h"><h2>{l.name}</h2>{l.rule && d.subject.key !== l.key && <Hover className="term small soft" card={<p className="pre">{l.rule}</p>}>What is {l.name}?</Hover>}</div>
        {l.method.map((m) => <p key={m} className="says">{m}</p>)}{l.caution && <p className="warn small">{l.caution}</p>}<Groups groups={l.groups} name={l.name} to={to} self={d.subject.kind === "skill" && d.loops[0] === l ? d.subject.name : undefined} /></section>)}
      {d.subject.kind === "measured" && <Measured job={job2} n={n} error={lost} name={d.subject.name} to={to} foe={FOE[enemy] ?? "a boss"} />}
      {d.subject.kind === "skill" && <Damage job={job2} n={n} error={lost} name={d.subject.name} foe={FOE[enemy] ?? "a boss"} build={build} main={d.subject.main} to={to} />}
      {(d.gives.length > 0 || d.uses.length > 0) && <section className="stack tight"><h2>How {d.subject.name} ties in</h2>
        <div className="ties">{d.uses.map((u) => <div key={u.key}><h3><Link href={to(u.key) ?? "#"} scroll={false}>{u.name}</Link></h3><Lines rows={u.rows} to={to} /></div>)}
          {d.gives.map((x) => <div key={x.title}><h3>{x.title}</h3>{x.line && <p className="says">{x.line}</p>}<Lines rows={x.who} to={to} /></div>)}</div></section>}
      <p className="small dim">{d.subject.kind === "loop" ? "Everything here is quoted from the game's own text, not calculated." : "Percentages come from Path of Building. Sentences are quoted from the game's own text."} Hover or tap a picture for the full wording.</p></>}
  </div>;
}

const Steps = ({ steps, to }: { steps: TextPart["steps"]; to: (k?: string) => string | undefined }) => <ol className="flow">{steps.map((s, n) => <li key={n}><span className="with">{s.who.map((v, k) => <Hover key={k} className={`face k-${v.kind}`} label={v.name} card={<Card v={v} />}><Face v={v} size={34} /></Hover>)}{!s.who.length && !s.link && <span className="warn small">Nothing in your build</span>}</span>
  <b>{s.link && to(s.link) ? <Link href={to(s.link)!} scroll={false}>{s.title}</Link> : s.title}</b><small className="soft">{s.who.map((v) => v.name).join(", ")}</small>{s.quote && <small className="dim">{s.quote}</small>}</li>)}</ol>;

function Damage({ job, n, error, name, foe, build, main, to }: { job: string; n?: NumberPart; error?: string; name: string; foe: string; build: number; main?: boolean; to: (k?: string) => string | undefined }) {
  if (error) return <p className="notice error" role="alert">{error}</p>;
  if (!n) return <Working job={job}>Taking things away one at a time to see what the damage rests on…</Working>;
  if (!n.damage) return <section className="stack tight"><h2>Damage</h2><p className="soft">Path of Building has no damage number for {name}, so nothing can be measured here.</p></section>;
  const max = n.rows[0]?.value;
  return <section className="stack tight"><div className="section-h"><h2>What its damage rests on</h2><span className="soft small">{whole(n.damage)} a second{n.minion ? " from one minion" : ""} against {foe}</span></div>
    <p className="soft small">Each row is what you would lose without that one thing. They work on each other, so the rows do not add up to a total.{n.impale && " Damage stored in Impales is not in this number, so the skill does more than it shows."}</p>
    <div className="pair"><div><Lines rows={n.rows} first={12} max={max} unit="%" sign="−" to={to} /></div>
      <div className="stack tight">{n.sometimes.length > 0 && <div><h3>Only in some situations</h3><p className="soft small">Not in the number above. Each shows what it is worth while the answer is yes.</p><Lines rows={n.sometimes} max={max} unit="%" to={to} /></div>}
        {n.drags.length > 0 && <div><h3>Holds the damage back</h3><p className="soft small">Damage you would gain without it. It may be there for another reason.</p><Lines rows={n.drags} max={max} unit="%" sign="+" to={to} /></div>}
        {n.unread.length > 0 && <details><summary>{n.unread.length} things the calculator cannot fully read</summary><Lines rows={n.unread.map((v) => ({ ...v, value: undefined }))} first={99} to={to} /></details>}
        {main && <p className="small">For what could add more damage, see <Link href={`/upgrade?b=${build}`}>Upgrades</Link>.</p>}</div></div></section>;
}

function Measured({ job, n, error, name, to, foe }: { job: string; n?: NumberPart; error?: string; name: string; to: (k?: string) => string | undefined; foe: string }) {
  if (error) return <p className="notice error" role="alert">{error}</p>;
  if (!n) return <Working job={job}>Taking things away one at a time to see what your {name.toLowerCase()} rests on…</Working>;
  const have = n.groups.filter((x) => !x.could.length && x.have.length), could = n.groups.filter((x) => x.could.length), m = n.mana, short = m ? m.cost - m.regen - m.leech : 0;
  const side = (l: Group[], plan?: string) => l.map((x) => <div key={x.title}><h3>{x.title}{x.unit && <span className="small dim"> {x.unit}</span>}</h3><Lines rows={plan ? x.could : x.have} first={6} max={(plan ? x.could : x.have)[0].value === undefined ? undefined : Math.max(...(plan ? x.could : x.have).map((v) => v.value ?? 0))} sign={plan ? "+" : ""} plan={plan} to={to} /></div>);
  return <section className="stack tight">{m && <p>{m.cost <= 0 ? <>{m.skill} costs no mana.</> : <>If you use {m.skill} without stopping it costs <b>{whole(m.cost)}</b> mana a second. You regenerate <b>{whole(m.regen)}</b>{m.leech > 0 && <> and leech about <b>{whole(m.leech)}</b> from {foe}</>}. {short > 0 ? <>That empties your {whole(m.pool)} mana in about <b>{(m.pool / short).toFixed(0)} seconds</b>, before flasks.</> : <>That keeps up.</>}</>}</p>}
    {n.totals?.map((t) => <p key={t.name}>You have <b>{whole(t.value)}</b> {t.name === "Spirit" ? t.name : t.name.toLowerCase()}.</p>)}<p className="soft small">Each row is what you would lose without that one thing, so rows can overlap.</p>
    {could.length ? <div className="pair"><div className="stack tight"><h2>In your build</h2>{side(have)}</div><div className="stack tight"><h2>Not used</h2>{side(could, name)}</div></div> : <div className="pair">{side(have)}</div>}</section>;
}
