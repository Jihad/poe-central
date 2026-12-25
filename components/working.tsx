"use client";
import { useEffect, useState } from "react";
import type { Progress } from "@/lib/progress";
import { slotName } from "./pics";

/** An id under which one request can be followed. Plain random letters, because crypto.randomUUID needs https. */
export const newJob = () => Array.from({ length: 3 }, () => Math.random().toString(36).slice(2, 10).padEnd(8, "0")).join("");

/** Shows what the engine is really doing for a request. The bar only moves when the engine says that it got further. */
export function Working({ job, children }: { job: string; children?: React.ReactNode }) {
  const [p, set] = useState<Progress | null>(null), [lost, setLost] = useState(false), [seconds, tick] = useState(0);
  useEffect(() => {
    let on = true, misses = 0, timer: ReturnType<typeof setTimeout>;
    const began = Date.now(), clock = setInterval(() => tick(Math.floor((Date.now() - began) / 1000)), 500);
    set(null); setLost(false); tick(0);
    const look = async () => {
      try {
        const r = await fetch(`/api/progress?job=${job}`, { cache: "no-store", signal: AbortSignal.timeout(5000) });
        if (!r.ok) throw new Error();
        const now = (await r.json()) as Progress;
        if (!on) return;
        misses = 0; setLost(false); set(now);
      } catch { if (on && ++misses >= 3) setLost(true); }
      if (on) timer = setTimeout(look, 500);
    };
    timer = setTimeout(look, 250);
    return () => { on = false; clearTimeout(timer); clearInterval(clock); };
  }, [job]);
  const running = p?.state === "running", part = running && p.of ? Math.min(1, (p.done ?? 0) / p.of) : undefined, bad = lost || !!(running && p.stuck);
  const say = lost ? "The app is not answering. Check your connection, or whether the app is still running." : bad ? `No sign of life from the engine for ${Math.round((p?.quiet ?? 0) / 1000)} seconds. It restarts by itself in ${Math.ceil((p?.restart ?? 0) / 1000)} seconds if this goes on.`
    : p?.state === "waiting" ? (p.ahead ? `Waiting in line: ${p.ahead} calculation${p.ahead > 1 ? "s" : ""} before yours` : "Next in line") : running && p.step ? (/^(Weapon|Ring) \d/.test(p.step) ? slotName(p.step) : p.step) : "Working";
  return <div className={`working ${bad ? "bad-news" : ""}`}>{children && <p className="soft" role="status">{children}</p>}
    <div className="workbar" role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={part === undefined ? undefined : Math.round(part * 100)} aria-valuetext={say}>
      {part !== undefined ? <i key="part" style={{ width: `${part * 100}%` }} /> : running && !!p.beats && <i key="step" className="step" style={{ left: `${((p.beats * 7) % 100) * .88}%` }} />}</div>
    <p className="small"><span className={bad ? "warn" : "soft"} role={bad ? "alert" : undefined}>{say}</span><span className="dim num">{part !== undefined && p?.of !== 1 && `${Math.round(part * 100)}%, `}{seconds} s</span></p></div>;
}
