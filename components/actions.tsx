"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { call, message } from "./client";
import { newJob, Working } from "./working";

/** A button that sends one request, then refreshes the page. */
export function Act({ url, method = "POST", data, children, done, className = "btn", confirm }: { url: string; method?: string; data?: unknown; children: React.ReactNode; done?: string; className?: string; confirm?: string }) {
  const router = useRouter();
  const [state, set] = useState<"" | "busy" | "done" | string>("");
  const [pending, start] = useTransition();
  return <button className={className} disabled={state === "busy" || pending || (state === "done" && !!done)} title={state && state !== "busy" && state !== "done" ? state : undefined}
    onClick={async () => {
      if (confirm && !window.confirm(confirm)) return;
      set("busy");
      try { await call(url, method, data ?? {}); set("done"); start(() => router.refresh()); } catch (e) { set(message(e)); }
    }}>{state === "busy" || pending ? "Working…" : state === "done" && done ? done : state && state !== "done" ? "Failed, try again" : children}</button>;
}
export const AddToPlan = ({ title, note = "" }: { title: string; note?: string }) => <Act url="/api/plan" data={{ title, note }} done="In plan" className="btn mini"><span aria-hidden>+</span> Plan</Act>;

type Option = { id: number; label: string; mine: boolean; /** The friend it belongs to. */ group?: string };
const groupOf = (o: Option) => (o.group ? `${o.group}'s account` : o.mine ? "Mine" : "Other people's");
const Grouped = ({ options }: { options: Option[] }) => <>{[...new Set(options.map(groupOf))].map((t) => <optgroup key={t} label={t}>{options.filter((o) => groupOf(o) === t).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</optgroup>)}</>;
/** Chooses the build that every My Build page is about, and remembers it. */
export function PickBuild({ value, options }: { value: number; options: Option[] }) {
  const router = useRouter(), [busy, setBusy] = useState(false);
  if (!options.length) return null;
  return <select aria-label="Build in use" value={value} disabled={busy} onChange={async (e) => { setBusy(true); try { await call(`/api/builds/${e.target.value}`, "PATCH", { use: true }); const u = new URL(location.href); u.searchParams.delete("b"); router.push(u.pathname + u.search); router.refresh(); } finally { setBusy(false); } }}>
    {!options.some((o) => o.id === value) && <option value={value}>Sample</option>}<Grouped options={options} /></select>;
}
/** Chooses one saved version through the address, for Compare. */
export function PickVersion({ value, options, name, label }: { value: number; options: Option[]; name: string; label: string }) {
  const router = useRouter();
  return <select aria-label={label} value={value} onChange={(e) => { const u = new URL(location.href); u.searchParams.set(name, e.target.value); router.push(u.pathname + u.search); }}><Grouped options={options} /></select>;
}

export function Settings({ id, enemy, mainGroup, penalty, skills }: { id: number; enemy: string; mainGroup: number; penalty: number; skills: { index: number; name: string }[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(""), [error, setError] = useState("");
  const save = async (data: object) => { const job = newJob(); setBusy(job); setError(""); try { await call(`/api/versions/${id}`, "PATCH", data, job); router.refresh(); } catch (e) { setError(message(e)); } setBusy(""); };
  return <div className="settings"><div className="row end">
    <label className="field">Damage is for<select disabled={!!busy} value={mainGroup} onChange={(e) => save({ mainGroup: +e.target.value })}>{skills.map((s) => <option key={s.index} value={s.index}>{s.name}</option>)}</select></label>
    <label className="field">Fighting<select disabled={!!busy} value={enemy} onChange={(e) => save({ enemy: e.target.value })}><option value="None">Normal monsters</option><option value="Boss">A boss</option><option value="Pinnacle">A pinnacle boss</option><option value="Uber">An uber pinnacle boss</option></select></label>
    <label className="field">Resistance penalty<select disabled={!!busy} value={penalty} onChange={(e) => save({ resistancePenalty: +e.target.value })}>{[["Act 1", 0], ["Act 2", -10], ["Act 3", -20], ["Act 4", -30], ["Act 5", -40], ["Act 6", -50], ["Endgame", -60]].map(([n, v]) => <option key={v} value={v}>{n} ({v}%)</option>)}</select></label></div>{busy && <Working job={busy}>Recalculating the build…</Working>}{error && <p className="notice error" role="alert">{error}</p>}</div>;
}
