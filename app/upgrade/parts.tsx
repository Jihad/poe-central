"use client";
import { useEffect, useState } from "react";
import { call, message } from "@/components/client";
import { Hover } from "@/components/hover";
import { newJob, Working } from "@/components/working";
import { slotName } from "@/components/pics";
import { signed } from "@/lib/format";

export const Delta = ({ v }: { v: number }) => <span className={v > 0.05 ? "good" : v < -0.05 ? "bad" : "dim"}>{Math.abs(v) < 0.05 ? <>–<span className="sr">no change</span></> : signed(v)}</span>;

/** A change as a number with a bar behind it, so the biggest gains stand out. */
export const Bar = ({ v, max }: { v: number; max: number }) => <span className="gain"><i className={v < 0 ? "neg" : ""} style={{ width: `${Math.min(100, (Math.abs(v) / (max || 1)) * 100)}%` }} /><Delta v={v} /></span>;
export const most = (l: { dmg: number; ehp: number }[], k: "dmg" | "ehp") => Math.max(0.1, ...l.map((x) => Math.abs(x[k])));
export const Head = () => <div className="opt head" aria-hidden><span /><span /><span>Damage</span><span>Defence</span><span /></div>;

/** Runs one engine request when the tab opens. */
export function useEngine<T>(build: number, req: object) {
  const [data, set] = useState<T | null>(null), [error, setError] = useState(""), [job, setJob] = useState(""), [turn, setTurn] = useState(0);
  const key = JSON.stringify(req);
  useEffect(() => { let on = true; const id = newJob(); setJob(id); set(null); setError(""); call<T>("/api/engine", "POST", { build, ...JSON.parse(key) }, id).then((d) => on && set(d), (e) => on && setError(message(e))); return () => { on = false; }; }, [build, key, turn]);
  return { data, wait: { error, job, again: () => setTurn(turn + 1) } };
}
export const State = ({ error, job, again, children = "Testing options on your build…" }: { error: string; job: string; again: () => void; children?: React.ReactNode }) => error ? <div className="notice error row" role="alert"><span>{error}</span><button type="button" className="btn mini" onClick={again}>Try again</button></div> : <Working job={job}>{children}</Working>;

/** A slot in the middle of a sentence. */
export const inWords = (s: string) => slotName(s).toLowerCase();
/** What the numbers take for granted because it was ticked in Path of Building. */
export const Assumes = ({ list }: { list: string[] }) => list.length ? <Hover className="chip assumes" card={<><p>Path of Building says yes to these, so the numbers count on them:</p><ul>{list.map((l) => <li key={l}>{l.replace(/[?:]*$/, "?")}</li>)}</ul><p className="dim">If a change ends one of them, it is worth less than it looks.</p></>}>Counts on {list.length} situation{list.length > 1 && "s"} being true</Hover> : null;
export const Losses = ({ list, lead = "You would lose" }: { list: string[]; lead?: string }) => list.length ? <small className="warn">{lead} {list.join(", ")}.</small> : null;
