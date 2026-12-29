import { randomUUID } from "node:crypto";
import { Suspense } from "react";
import { AddToPlan, PickBuild } from "@/components/actions";
import { Hover } from "@/components/hover";
import { Pic } from "@/components/icon";
import { NodeCard, slotName } from "@/components/pics";
import { Viewing } from "@/components/viewing";
import { Working } from "@/components/working";
import { ask } from "@/lib/answers";
import { current } from "@/lib/current";
import { getGuide } from "@/lib/db";
import { compareGuide, ids, type Stage, type Found, type GuideView, type Have, type Row, type SlotView } from "@/lib/guide";
import { gemIcon, itemIcon, nodeIcon } from "@/lib/icons";
import { track } from "@/lib/progress";
import type { Snapshot } from "@/lib/types";
import { AddGuide, PickStage } from "./guide";
export const metadata = { title: "Follow a guide" };

const MARK: Record<Have, [string, string, string]> = { have: ["✓", "good", "Have"], lower: ["↑", "warn", "Have, but lower"], missing: ["○", "bad", "Missing"], unknown: ["?", "dim", "Can't tell"] };
const Mark = ({ s }: { s: Have }) => <span className={`mark ${MARK[s][1]}`} title={MARK[s][2]}><span aria-hidden>{MARK[s][0]}</span><span className="sr">{MARK[s][2]}: </span></span>;
const RANK: Have[] = ["missing", "lower", "unknown", "have"], byNeed = <T extends { state: Have }>(l: T[]) => [...l].sort((a, b) => RANK.indexOf(a.state) - RANK.indexOf(b.state));
const tally = (l: { state: Have }[]) => { const j = l.filter((x) => x.state !== "unknown"); return j.length ? `${j.filter((x) => x.state !== "missing").length} of ${j.length}` : ""; };

/** Every stage repeats the title of the guide, often cut off. The part before it is the stage. */
const shortNames = (l: string[]) => { const s = l.map((n) => n.split(" - ")[0]); return new Set(s).size === l.length ? s : l; };
const lacks = (l: Row[]) => l.filter((r) => r.state === "missing").map((r) => r.name);

export default async function Page({ searchParams }: { searchParams: Promise<{ b?: string }> }) {
  const { user, snap, options } = await current((await searchParams).b);
  if (!snap) return <p>No build yet.</p>;
  const saved = snap.demo ? null : getGuide(user.id, snap.build), stage = saved?.guide.stages[saved.stage];
  const job = randomUUID();
  return <><header className="top"><div><h1>Follow a guide</h1><p className="soft">{stage && saved ? <>{saved.guide.stages.length > 1 ? stage.name.split(" - ").slice(1).join(" - ") || stage.name : stage.name}{stage.author && ` by ${stage.author}`}{stage.link && <>, <a href={stage.link} target="_blank" rel="noreferrer">open the guide</a></>}</> : "See what a build guide asks for that you do not have yet."}</p></div><PickBuild value={snap.build} options={options} /></header>
    <Viewing snap={snap} at="/guide" />
    {snap.demo ? <p className="notice">This is the sample build. Add your own under Builds, then come back with a guide.</p> : !saved || !stage ? (snap.owner ? <p className="soft">{snap.owner} has not added a guide to this build.</p> : <AddGuide build={snap.build} />) : <>
      {!snap.owner && <div className="row between">{saved.guide.stages.length > 1 ? <PickStage build={snap.build} value={saved.stage} stages={shortNames(saved.guide.stages.map((s) => s.name))} level={snap.summary.level} /> : <span />}<AddGuide build={snap.build} replace /></div>}
      <Suspense key={`${snap.id}:${saved.stage}:${saved.addedAt}`} fallback={<Working job={job}>Comparing the guide with your build…</Working>}><Compared stage={stage} snap={snap} user={user.id} job={job} /></Suspense></>}</>;
}

async function Compared({ stage, snap, user, job }: { stage: Stage; snap: Snapshot; user: string; job: string }) {
  let view: GuideView | null = null, error = "";
  try { view = compareGuide(stage, snap.summary, await track(job, user, () => ask<Found>(snap.id, { cmd: "guide", ...ids(stage) }))); } catch (e) { error = e instanceof Error ? e.message : "This guide could not be compared"; }
  const first = view && (view.slots.find((s) => s.unique?.state === "missing" && !s.from)?.unique?.name ?? view.skills.find((k) => k.state === "missing")?.name ?? view.slots.flatMap((s) => (s.from ? [] : s.wants)).find((w) => w.state === "missing")?.name ?? view.passives.find((p) => p.state === "missing")?.name);
  return view ? <Checklist v={view} level={snap.summary.level} name={snap.name} mine={snap.summary.ascendancy} first={first ?? undefined} intro={stage.description} /> : <p className="notice error" role="alert">{error}</p>;
}

function Checklist({ v, level, name, mine, first, intro }: { v: GuideView; level: number; name: string; mine: string; first?: string; intro: string }) {
  const uniques = byNeed(v.slots.flatMap((s) => (s.unique ? [{ ...s.unique, slot: s.slot, from: s.from }] : []))), gear = v.slots.filter((s) => s.wants.length || s.notes.length || s.base), nodes = byNeed(v.passives), missing = nodes.filter((n) => n.state === "missing"), have = nodes.filter((n) => n.state === "have"), skills = byNeed(v.skills), done = (k: (typeof skills)[number]) => k.state === "have" && k.supports.every((s) => s.state === "have"), Skill = ({ k }: { k: (typeof skills)[number] }) => <div><h3><Pic src={gemIcon(k.name, false)} name={k.name} size={28} />{k.name} <span className={`small ${MARK[k.state][1]}`}>{k.state === "missing" ? "Missing" : k.state === "unknown" ? "Can't tell" : ""}</span>{(k.state === "missing" || lacks(k.supports).length > 0) && <AddToPlan title={k.state === "missing" ? `Get ${k.name}` : `Finish the supports of ${k.name}`} note={`For ${name}, from the guide.${lacks(k.supports).length ? ` Supports: ${lacks(k.supports).join("; ")}.` : ""}`} />}</h3><Rows list={byNeed(k.supports)} icon={(n) => gemIcon(n, true)} />{k.text && <p className="small soft pre">{k.text}</p>}</div>;
  const wrong = v.ascendancy && v.ascendancy !== mine;
  return <>{wrong && <p className="notice warn">This guide is for {v.ascendancy}, and {name} is {mine}, so most of it will not fit.</p>}<section className="stack tight"><h2>{v.counts.of ? `You have ${v.counts.have} of the ${v.counts.of} things this guide asks for${first && !wrong ? `. Start with ${first}` : ""}` : "This guide has nothing that can be checked"}</h2>
      <p className="small soft">Only what can be checked is counted. Uniques may be optional, so read what the guide says about them before you buy.</p>{intro && <details><summary>What the author says</summary><p className="soft pre">{intro}</p></details>}</section>
    {uniques.length > 0 && <section><h2>Uniques <span className="small dim">{tally(uniques)}</span></h2><ul className="checks">{uniques.map((u) => <li key={u.slot}><Mark s={u.state} /><span className="with"><Pic src={itemIcon(u.name, undefined, "UNIQUE")} name={u.name} size={28} /><span>{u.name} <span className="small dim">{slotName(u.slot)}{u.from && `, from level ${u.from}`}</span></span></span>{u.state === "missing" && <AddToPlan title={`Get ${u.name}`} note={`For ${name}, from the guide. ${slotName(u.slot)}.`} />}</li>)}</ul></section>}
    {gear.length > 0 && <section><h2>Gear <span className="small dim">{tally(gear.flatMap((s) => s.wants))}</span></h2>{gear.some((s) => s.example) && <p className="small soft">Lists with exact numbers are an example item. Match the kinds of modifier, not the numbers.</p>}<div className="guide-slots">{gear.map((s) => <Gear key={s.slot} s={s} name={name} />)}</div></section>}
    {skills.length > 0 && <section><h2>Skills and supports <span className="small dim">{tally(skills.flatMap((k) => [k, ...k.supports]))}</span></h2><div className="guide-slots">{skills.filter((k) => !done(k)).map((k, n) => <Skill key={n} k={k} />)}</div>{skills.some(done) && <details><summary>{skills.filter(done).length} complete</summary><div className="guide-slots">{skills.filter(done).map((k, n) => <Skill key={n} k={k} />)}</div></details>}{v.later > 0 && <p className="small dim">{v.later} more come later than level {level}.</p>}</section>}
    {(nodes.length > 0 || v.small.of > 0) && <section><h2>Passives <span className="small dim">{tally(nodes)} notables and keystones, {v.small.have} of {v.small.of} small ones</span></h2>
      {missing.length > 0 ? <><p className="small soft">Closest to your tree first.</p><div className="nodes">{missing.map((n) => <Hover key={n.id} className={`node ${n.type === "Keystone" ? "key" : ""}`} card={<NodeCard n={n} kind={n.type} />}><Pic src={nodeIcon(n.icon)} name={n.name} size={30} /><span>{n.name}<small className="dim">{n.ascendancy ? "ascendancy" : n.dist ? `${n.dist} point${n.dist > 1 ? "s" : ""} away` : "not reachable from here"}</small></span></Hover>)}</div></> : nodes.length > 0 && <p className="good">You have all of them.</p>}
      {have.length > 0 && missing.length > 0 && <details><summary>{have.length} you have</summary><p className="soft">{have.map((n) => n.name).join(", ")}</p></details>}{v.unknownPassives > 0 && <p className="small dim">{v.unknownPassives} passives in the file are not in this version of the tree, so they are left out. The guide may be from another patch.</p>}</section>}</>;
}
function Rows({ list, icon }: { list: Row[]; icon?: (n: string) => string | undefined }) {
  return <ul className="checks">{list.map((r, n) => <li key={n}><Mark s={r.state} /><span className="with">{icon && <Pic src={icon(r.name)} name={r.name} size={22} />}<span>{r.name}{r.state === "lower" && <span className="small warn"> {r.note ?? "have, but lower"}</span>}{r.state === "unknown" && <span className="small dim"> can't tell</span>}</span></span></li>)}</ul>;
}
function Gear({ s, name }: { s: SlotView; name: string }) {
  return <div><h3>{slotName(s.slot)} <span className="small dim">{tally(s.wants)}{s.from && ` from level ${s.from}`}</span>{lacks(s.wants).length > 0 && <AddToPlan title={`Find ${slotName(s.slot).toLowerCase()} for the guide on ${name}`} note={`For ${name}, ${slotName(s.slot).toLowerCase()}. Look for: ${lacks(s.wants).join("; ")}.`} />}</h3>{s.base && <p className="small soft">{s.base}{s.wearing ? `, you wear ${s.wearing}` : ", you wear nothing here"}</p>}
    <Rows list={byNeed(s.wants)} />{s.notes.length > 0 && <p className="small soft pre">{s.notes.join("\n")}</p>}</div>;
}
