"use client";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Choice } from "@/lib/types";
import { call, message } from "./client";

/** Makes a build, and one of its versions, the one that every page is about. It stays until another is chosen. */
function useChoose() {
  const router = useRouter(), [busy, setBusy] = useState(false), [pending, start] = useTransition(), [error, setError] = useState("");
  const choose = async (build: number, version?: number, to?: string) => {
    setBusy(true); setError("");
    try { await call(`/api/builds/${build}`, "PATCH", { use: true, version }); start(() => { if (to) router.push(to); router.refresh(); }); } catch (e) { setError(message(e)); }
    setBusy(false);
  };
  return { choose, busy: busy || pending, error };
}
/** Above every page: which build this is all about. */
export function Picker({ list, build, version }: { list: Choice[]; build: number; version: number }) {
  const { choose, busy, error } = useChoose(), path = usePathname(), now = list.find((c) => c.id === build), to = path === "/build/compare" ? path : undefined;
  if (!list.length) return null;
  return <div className="picker" aria-busy={busy}><label><span className="dim small">Build</span><select value={build} disabled={busy} onChange={(e) => choose(+e.target.value, undefined, to)}>{!now && <option value={build}>Sample</option>}
    {[...new Set(list.map((c) => c.group))].map((g) => <optgroup key={g} label={g}>{list.filter((c) => c.group === g).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}</select></label>
    {now && now.versions.length > 1 && <label><span className="dim small">Version</span><select value={version} disabled={busy} onChange={(e) => choose(build, +e.target.value, to)}>{now.versions.map((v, n) => <option key={v.id} value={v.id}>{n ? v.label : v.label.replace(",", " (latest),")}</option>)}</select></label>}
    {now?.owner && <span className="small soft">{now.owner}&apos;s, view only</span>}{busy && <span className="small soft" role="status">Opening…</span>}{error && <span className="small bad" role="alert">{error}</span>}</div>;
}
export function Open({ build, version, className = "btn mini", children = "Open" }: { build: number; version?: number; className?: string; children?: React.ReactNode }) {
  const { choose, busy, error } = useChoose();
  return <button type="button" className={className} disabled={busy} title={error || undefined} onClick={() => choose(build, version, "/build")}>{busy ? "Opening…" : error ? "Failed, try again" : children}</button>;
}
