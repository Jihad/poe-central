"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Act } from "@/components/actions";
import { call, message } from "@/components/client";

export function AddGuide({ build, replace }: { build: number; replace?: boolean }) {
  const router = useRouter(), input = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const add = async (f?: File) => {
    if (!f) return;
    setBusy(true); setError("");
    try {
      if (f.size > 3_500_000) throw new Error("That file is too large to be a build guide.");
      const data = await new Promise<string>((done, bad) => { const r = new FileReader(); r.onload = () => done(String(r.result).split(",")[1] ?? ""); r.onerror = () => bad(new Error("The file could not be read.")); r.readAsDataURL(f); });
      await call("/api/guide", "POST", { build, file: f.name, data }); router.refresh();
    } catch (e) { setError(message(e)); }
    setBusy(false); if (input.current) input.current.value = "";
  };
  const file = <input ref={input} type="file" accept=".build,.zip,.json" className="sr" tabIndex={-1} aria-label="Build guide file" onChange={(e) => add(e.target.files?.[0])} />, pick = () => input.current?.click();
  if (replace) return <div className="stack tight"><div className="row">{file}<button type="button" className="btn mini" disabled={busy} onClick={pick}>{busy ? "Reading…" : "Use another guide"}</button><Act className="btn mini" url="/api/guide" method="DELETE" data={{ build }} confirm="Remove this guide from the build?">Remove</Act></div>{error && <p className="notice error" role="alert">{error}</p>}</div>;
  return <section className="drop stack" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); add(e.dataTransfer.files[0]); }}><h2>Add the guide's build file</h2>
    <p>On Mobalytics, open the guide and choose Build Planner Export, then Download Build File. Maxroll and Path of Building can export one too. Then add the .build or .zip file here.</p><div>{file}<button type="button" className="btn main" disabled={busy} onClick={pick}>{busy ? "Reading the guide…" : "Choose the file"}</button></div>
    {error && <p className="notice error" role="alert">{error}</p>}<p className="small dim">It stays in your account and is only compared with this build.</p></section>;
}
export function PickStage({ build, value, stages, level }: { build: number; value: number; stages: string[]; level: number }) {
  const router = useRouter(), [busy, setBusy] = useState(false), [error, setError] = useState("");
  return <div className="stack tight"><label className="row">Stage <select value={value} disabled={busy} onChange={async (e) => { setBusy(true); setError(""); try { await call("/api/guide", "PATCH", { build, stage: +e.target.value }); router.refresh(); } catch (x) { setError(message(x)); } setBusy(false); }}>{stages.map((s, n) => <option key={n} value={n}>{s}</option>)}</select></label><span className="small dim">Pick the one for level {level}.</span>{error && <p className="notice error" role="alert">{error}</p>}</div>;
}
