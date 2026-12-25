import "server-only";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { inflateSync } from "node:zlib";
import { ENGINE } from "./paths";
import { beat, join, leave, LIMITS, remember, type Job } from "./progress";
import type { Summary } from "./types";

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void; job: Job; timer: NodeJS.Timeout };
type Worker = { proc: ChildProcessWithoutNullStreams; pending: Map<number, Pending>; loaded: string };
// Survives dev-server reloads, so only one engine process ever runs.
const g = globalThis as unknown as { __pob?: { worker?: Worker; seq: number; queue: Promise<unknown> } };
const state = (g.__pob ??= { seq: 0, queue: Promise.resolve() });
const SRC = path.join(/*turbopackIgnore: true*/ ENGINE, "pob/src");

export function engineStatus(): { ready: boolean; version: string } {
  const manifest = path.join(/*turbopackIgnore: true*/ ENGINE, "pob/manifest.xml");
  if (!existsSync(manifest)) return { ready: false, version: "" };
  return { ready: true, version: /<Version number="([^"]+)"/.exec(readFileSync(manifest, "utf8"))?.[1] ?? "unknown" };
}

function start(): Worker {
  if (!engineStatus().ready) throw new Error("The Path of Building engine is not installed yet. Run: npm run setup");
  const proc = spawn("luajit", ["../../worker.lua"], {
    cwd: SRC, env: { ...process.env, ENGINE_DIR: ENGINE, LUA_PATH: "../runtime/lua/?.lua;../runtime/lua/?/init.lua;;" },
  });
  const w: Worker = { proc, pending: new Map(), loaded: "" };
  proc.stderr.resume();
  const stop = (why: string) => {
    for (const p of w.pending.values()) { clearInterval(p.timer); p.reject(new Error(why)); }
    w.pending.clear();
    if (state.worker === w) state.worker = undefined;
  };
  proc.on("error", (e) => stop((e as NodeJS.ErrnoException).code === "ENOENT" ? "LuaJIT is missing. On a Mac: brew install luajit" : e.message));
  proc.on("exit", () => stop("The calculation engine stopped. Try again."));
  proc.stdin.on("error", () => {});
  createInterface({ input: proc.stdout }).on("line", (line) => {
    let m: { id: number; ok: boolean; result?: unknown; error?: string; progress?: { step: string; done?: number; of?: number } };
    try { m = JSON.parse(line); } catch { return; }
    const p = w.pending.get(m.id);
    if (!p) return;
    if (m.progress) { beat(p.job, { step: m.progress.step, done: m.progress.done, of: m.progress.of }); return; }
    w.pending.delete(m.id); clearInterval(p.timer);
    if (m.ok) p.resolve(m.result); else p.reject(new Error(m.error ?? "The engine could not calculate this"));
  });
  return w;
}

function send<T>(req: Record<string, unknown>, job: Job): Promise<T> {
  const fresh = !state.worker, loading = req.cmd === "load", began = Date.now();
  const w = (state.worker ??= start());
  const id = ++state.seq;
  return new Promise<T>((resolve, reject) => {
    beat(job, { state: "running", loading, step: loading ? (fresh ? "Starting the engine and reading the build" : "Reading the build") : "Starting", done: undefined, of: undefined });
    // An engine that has gone silent, or never finishes, is replaced. One that is slow but still reports may go on.
    const timer = setInterval(() => {
      const silent = Date.now() - job.beat > (loading ? LIMITS.stopLoading : LIMITS.stop);
      if (!silent && Date.now() - began < LIMITS.longest) return;
      clearInterval(timer); w.pending.delete(id); if (state.worker === w) state.worker = undefined; w.proc.kill("SIGKILL");
      reject(new Error(silent ? "The engine stopped responding, so it was restarted. Please try again." : "The calculation took too long, so it was stopped."));
    }, 1000);
    w.pending.set(id, { resolve: resolve as (v: unknown) => void, reject, job, timer });
    w.proc.stdin.write(JSON.stringify({ ...req, id }) + "\n");
  });
}

/** One job at a time: the engine holds a single build in memory. */
function exclusive<T>(work: (job: Job) => Promise<T>): Promise<T> {
  const job = join(false), go = async () => { try { return await work(job); } finally { leave(job); } }, run = state.queue.then(go, go);
  state.queue = run.catch(() => {});
  remember(run, job);
  return run;
}

export type LoadOptions = { mainGroup?: number; enemy?: string; resistancePenalty?: number };
export function loadBuild(xml: string, opts: LoadOptions = {}): Promise<Summary & { xml: string }> {
  return exclusive(async (job) => {
    if (state.worker) state.worker.loaded = "";
    return tidy(await send<Summary & { xml: string }>({ cmd: "load", xml, ...opts }, job));
  });
}
export function run<T>(key: string, xml: string, req: Record<string, unknown>): Promise<T> {
  return exclusive(async (job) => {
    if (state.worker?.loaded !== key) { await send({ cmd: "load", xml }, job); state.worker!.loaded = key; }
    // After an error the build in the engine may be half changed, so the next request loads it again.
    try { return await send<T>(req, job); } catch (e) { if (state.worker) state.worker.loaded = ""; throw e; }
  });
}

/** Lua cannot tell an empty list from an empty object, so make the lists lists again. */
function tidy<T extends Summary>(s: T): T {
  const arr = <X,>(v: X[]): X[] => (Array.isArray(v) ? v : []);
  s.skills = arr(s.skills).map((k) => ({ ...k, gems: arr(k.gems).map((g) => ({ ...g, lines: arr(g.lines ?? []) })) }));
  s.items = arr(s.items).map((i) => ({ ...i, mods: i.mods ? arr(i.mods) : undefined, runes: (i.runes ? arr(i.runes) : []).map((r) => (typeof r === "string" ? { name: r } : r)) }));
  s.notables = arr(s.notables); s.keystones = arr(s.keystones); s.small = arr(s.small ?? []);
  return s;
}

/** A PoB share code (base64url of zlib XML), or the XML itself. */
export function decodeBuild(input: string): string {
  const text = input.trim();
  if (/^https?:\/\//i.test(text)) throw new Error("That is a link. Open the page, copy its Path of Building code, and paste the code here.");
  let xml = text;
  if (!text.startsWith("<")) {
    try { xml = inflateSync(Buffer.from(text.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/"), "base64"), { maxOutputLength: 20_000_000 }).toString("utf8"); }
    catch { throw new Error("That does not look like a complete Path of Building code. Copy it again and paste the whole thing."); }
  }
  if (/<PathOfBuilding[\s>]/.test(xml)) throw new Error("That is a Path of Exile 1 build. This app only handles Path of Exile 2.");
  if (!/<PathOfBuilding2[\s>]/.test(xml)) throw new Error("I could not find a Path of Exile 2 build in that text.");
  return xml;
}
