"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Act } from "@/components/actions";
import { call, message } from "@/components/client";
import { Pic } from "@/components/icon";
import { newJob, Working } from "@/components/working";
import { ago, day, short } from "@/lib/format";
import type { Build } from "@/lib/types";
type Entry = Build & { face?: string };
type Theirs = { name: string; builds: (Entry & { fixes: number })[] };

/** Paste is all it takes: a complete code or link is sent right away. */
function Paste({ label, busy, send }: { label: string; busy: string; send: (code: string) => void }) {
  const [code, setCode] = useState("");
  return <><label className="field">{label}<textarea required rows={3} value={code} disabled={!!busy} spellCheck={false} placeholder="Paste here and it starts by itself" onChange={(e) => setCode(e.target.value)}
    onPaste={(e) => { const t = e.clipboardData.getData("text").trim(); if (!code && t.length > 12) { e.preventDefault(); setCode(t); send(t); } }} /></label>
    {code && !busy && <div><button type="button" className="btn main" onClick={() => send(code)}>Try again</button></div>}{busy && <Working job={busy}>Calculating the build…</Working>}</>;
}
function Add({ first }: { first: boolean }) {
  const router = useRouter(), [mine, setMine] = useState(true), [name, setName] = useState(""), [busy, setBusy] = useState(""), [error, setError] = useState(""), [done, setDone] = useState(0);
  const send = async (code: string) => { const job = newJob(); setBusy(job); setError(""); try { await call("/api/builds", "POST", { code, name, mine }, job); setName(""); setDone(done + 1); router.refresh(); } catch (e) { setError(message(e)); } setBusy(""); };
  return <section className="stack add"><h2>Add a build</h2>
    <div className="chips" role="group" aria-label="Whose build"><button type="button" className="chip" aria-pressed={mine} onClick={() => setMine(true)}>Mine</button><button type="button" className="chip" aria-pressed={!mine} onClick={() => setMine(false)}>Someone else&apos;s</button></div>
    <label className="field">Name (optional)<input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder={mine ? "Your character" : "Whose build it is"} /></label>
    <Paste key={done} label="Path of Building code or share link" busy={busy} send={send} />{error && <p className="notice error" role="alert">{error}</p>}
    <details open={first}><summary>Where to get the code</summary><ol className="soft small stack tight">
      <li>Link your PlayStation account to your Path of Exile account, once.</li>
      <li>On <a href="https://poe.ninja" target="_blank" rel="noreferrer">poe.ninja</a>, connect that account and refresh your character. Other people&apos;s characters are listed there too.</li>
      <li>On the character page, use the Path of Building button to copy the code.</li></ol>
      <p className="soft small">Links from pobb.in, Maxroll, pob.codes, PoE2DB and Pastebin also work.</p></details></section>;
}

function Row({ b, mine }: { b: Entry; mine?: Entry }) {
  const router = useRouter(), menu = useRef<HTMLDetailsElement>(null), [sync, setSync] = useState(false), [busy, setBusy] = useState(""), [note, setNote] = useState(""), [error, setError] = useState(""), [name, setName] = useState(b.name);
  const v = b.versions[0], before = b.versions[1], url = `/api/builds/${b.id}`, foe = mine && mine.id !== b.id ? mine : undefined;
  const send = async (code: string) => { const job = newJob(); setBusy(job); setError(""); setNote(""); try { const r = await call<{ changed: boolean }>(url, "POST", { code }, job); setNote(r.changed ? "Synced. The version before it is kept." : "Synced. Nothing had changed."); setSync(false); router.refresh(); } catch (e) { setError(message(e)); } setBusy(""); };
  const change = async (data: object) => { setError(""); try { await call(url, "PATCH", data); if (menu.current) menu.current.open = false; router.refresh(); } catch (e) { setError(message(e)); } };
  return <article className={`build ${b.active ? "on" : ""}`}>
    <Pic src={b.face} name={b.name} size={52} />
    <div className="what"><h3>{b.name}</h3><p className="soft small">Level {v.level} {v.ascendancy}{v.skill && `, ${v.skill}`}</p><p className="dim small">Synced {ago(b.syncedAt)}{b.source && <>, from <a href={b.source} target="_blank" rel="noreferrer">{new URL(b.source).hostname}</a></>}</p></div>
    <dl><div><dt>Damage</dt><dd>{short(v.damage)}</dd></div><div><dt>Effective HP</dt><dd>{short(v.ehp)}</dd></div></dl>
    <div className="row acts">{b.active ? <span className="using">In use</span> : <Act className="btn mini" url={url} method="PATCH" data={{ use: true }}>Use</Act>}
      <button type="button" className="btn mini" aria-expanded={sync} onClick={() => { setSync(!sync); setNote(""); }}>Sync</button>
      {foe ? <Link className="btn mini" href={`/build/compare?a=${foe.versions[0].id}&b=${v.id}`}>Compare with {foe.name}</Link> : before && <Link className="btn mini" href={`/build/compare?a=${before.id}&b=${v.id}`}>What changed</Link>}</div>
    {(sync || note || error) && <div className="wide stack tight">{sync && <><p className="soft small">Refresh the character on poe.ninja, copy its code again and paste it.</p><Paste label={`New code for ${b.name}`} busy={busy} send={send} /></>}{note && <p className="good small" role="status">{note}</p>}{error && <p className="notice error" role="alert">{error}</p>}</div>}
    <details className="wide" ref={menu}><summary className="small">{b.versions.length > 1 ? `${b.versions.length} versions and options` : "Options"}</summary><div className="stack tight">
      {b.versions.length > 1 && <ul className="plain">{b.versions.map((x, n) => <li key={x.id} className="row small"><Link href={`/build?b=${x.id}`}>{day(x.createdAt)}, {new Date(x.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</Link><span className="soft">level {x.level}, {short(x.damage)} damage</span>{n > 0 && <Link href={`/build/compare?a=${x.id}&b=${v.id}`}>Compare with latest</Link>}<Act className="btn mini" url={`/api/versions/${x.id}`} method="DELETE" confirm="Delete this version? This cannot be undone.">Delete</Act></li>)}</ul>}
      <form className="row" onSubmit={(e) => { e.preventDefault(); change({ name }); }}><input aria-label="Name" value={name} maxLength={80} required onChange={(e) => setName(e.target.value)} /><button className="btn mini" disabled={!name.trim() || name === b.name}>Rename</button>
        <button type="button" className="btn mini" onClick={() => change({ mine: !b.mine })}>{b.mine ? "Move to other people's" : "Move to mine"}</button>
        <Act className="btn mini bad" url={url} method="DELETE" confirm={`Delete ${b.name} and ${b.versions.length > 1 ? `all ${b.versions.length} versions` : "its saved data"}? This cannot be undone.`}>Delete build</Act></form></div></details></article>;
}
/** A friend's build: everything can be looked at, nothing can be changed. */
function Look({ b, mine }: { b: Theirs["builds"][number]; mine?: Entry }) {
  const v = b.versions[0], before = b.versions[1];
  return <article className="build"><Pic src={b.face} name={b.name} size={52} />
    <div className="what"><h3><Link className="quiet" href={`/build?b=${v.id}`}>{b.name}</Link></h3><p className="soft small">Level {v.level} {v.ascendancy}{v.skill && `, ${v.skill}`}</p><p className="dim small">Synced {ago(b.syncedAt)}{b.active && ", in use"}</p></div>
    <dl><div><dt>Damage</dt><dd>{short(v.damage)}</dd></div><div><dt>Effective HP</dt><dd>{short(v.ehp)}</dd></div></dl>
    <div className="row acts"><Link className="btn mini" href={`/build?b=${v.id}`}>Open</Link>{mine && <Link className="btn mini" href={`/build/compare?a=${mine.versions[0].id}&b=${v.id}`}>Compare with {mine.name}</Link>}{before && <Link className="btn mini" href={`/build/compare?a=${before.id}&b=${v.id}`}>What changed</Link>}
      <span className={`small ${b.fixes ? "warn" : "good"}`}>{b.fixes ? `${b.fixes} thing${b.fixes > 1 ? "s" : ""} to check` : "Nothing to fix"}</span></div></article>;
}
function Friends({ list, mine }: { list: Theirs[]; mine?: Entry }) {
  return <section className="stack tight"><h2>Friends</h2><p className="soft small">Only you see this list. You can open their builds, not change them.</p>{list.map((f) => <details key={f.name} className="friend" open><summary><b>{f.name}</b> <span className="soft small">{f.builds.length ? `${f.builds.length} build${f.builds.length > 1 ? "s" : ""}` : "no builds yet"}</span></summary>
    {([["Theirs", true], ["Other people's", false]] as const).map(([t, own]) => { const l = f.builds.filter((b) => b.mine === own); return l.length > 0 && <div key={t} className="stack tight"><h3 className="small dim">{t}</h3>{l.map((b) => <Look key={b.id} b={b} mine={mine} />)}</div>; })}</details>)}</section>;
}
export function Builds({ list, friends }: { list: Entry[]; friends: Theirs[] }) {
  const mine = list.filter((b) => b.mine), others = list.filter((b) => !b.mine), rival = mine.find((b) => b.active) ?? mine[0];
  return <div className="split builds"><div className="stack wide">
    <section className="stack tight"><h2>Mine</h2>{mine.length ? mine.map((b) => <Row key={b.id} b={b} mine={rival} />) : <p className="soft">None yet. Until you add one, the pages show a sample Shadow.</p>}</section>
    <section className="stack tight"><h2>Other people&apos;s</h2>{others.length ? others.map((b) => <Row key={b.id} b={b} mine={rival} />) : <p className="soft">None yet. Add a build you want to study, and it can be compared with yours.</p>}</section>
    {friends.length > 0 && <Friends list={friends} mine={rival} />}</div>
    <Add first={!list.length} /></div>;
}
