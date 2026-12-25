import { AsyncLocalStorage } from "node:async_hooks";

/** One request to the engine, from the moment it joins the line until it is answered. */
export type Job = { state: "waiting" | "running" | "done"; step: string; loading?: boolean; done?: number; of?: number; beats: number; beat: number; since: number };
export type Progress = { state: "none" | "waiting" | "running"; ahead?: number; step?: string; done?: number; of?: number; beats?: number; /** Milliseconds since the engine last showed that it is working. */ quiet?: number; stuck?: boolean; restart?: number };
/** Silence after which people are told, and after which the engine is restarted. Reading a build is one long step without a sign of life. */
export const LIMITS = { tell: 8_000, stop: 30_000, tellLoading: 20_000, stopLoading: 60_000, longest: 180_000 };

type Track = { user: string; job?: Job };
const g = globalThis as unknown as { __tracks?: { byId: Map<string, Track>; now: AsyncLocalStorage<Track>; line: Job[]; of: WeakMap<Promise<unknown>, Job> } };
// Survives dev-server reloads, like the engine itself.
const all: NonNullable<typeof g.__tracks> = (g.__tracks ??= { byId: new Map(), now: new AsyncLocalStorage(), line: [], of: new WeakMap() });

/** Whatever the engine does for `fn` can be followed under this id, by this person only. The page makes up the id. */
export async function track<T>(id: string | null, user: string, fn: () => Promise<T>): Promise<T> {
  if (!id || !/^[\w-]{8,64}$/.test(id) || all.byId.has(id)) return fn();
  const t: Track = { user };
  all.byId.set(id, t);
  try { return await all.now.run(t, fn); } finally { all.byId.delete(id); }
}
export function join(loading: boolean): Job {
  const now = Date.now(), job: Job = { state: "waiting", step: "", loading, beats: 0, beat: now, since: now }, t = all.now.getStore();
  all.line.push(job);
  if (t) t.job = job;
  return job;
}
export function leave(job: Job) { job.state = "done"; const at = all.line.indexOf(job); if (at >= 0) all.line.splice(at, 1); }
export const beat = (job: Job, p: Partial<Job> = {}) => Object.assign(job, p, { beats: job.beats + 1, beat: Date.now() });
/** Several pages can wait for the same answer, so the job belongs to the answer too. */
export const remember = (p: Promise<unknown>, job: Job) => { all.of.set(p, job); };
export const follow = (p: Promise<unknown>) => { const t = all.now.getStore(), job = all.of.get(p); if (t && job) t.job = job; };

export function progress(id: string, user: string, now = Date.now()): Progress {
  const t = all.byId.get(id), job = t?.user === user ? t.job : undefined;
  if (!job || job.state === "done") return { state: "none" };
  if (job.state === "waiting") return { state: "waiting", ahead: Math.max(0, all.line.indexOf(job)) };
  const quiet = now - job.beat;
  return { state: "running", step: job.step, done: job.done, of: job.of, beats: job.beats, quiet, stuck: quiet > (job.loading ? LIMITS.tellLoading : LIMITS.tell), restart: Math.max(0, (job.loading ? LIMITS.stopLoading : LIMITS.stop) - quiet) };
}
