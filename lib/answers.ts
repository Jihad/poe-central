import "server-only";
import { createHash } from "node:crypto";
import { getXml } from "./db";
import { run } from "./engine";
import { follow } from "./progress";

// The engine answers the same question about the same build the same way, so answers are kept. Do not change what this returns: others get the same object.
const g = globalThis as unknown as { __answers?: Map<string, Promise<unknown>> };
const kept = (g.__answers ??= new Map());
/** Not checked against the user: callers first open the build with readSnapshot. */
export function ask<T>(id: number, req: Record<string, unknown>): Promise<T> {
  const xml = getXml(id);
  if (!xml) throw new Error("That build no longer exists");
  const hash = createHash("sha1").update(xml).digest("hex"), key = `${hash}|${JSON.stringify(req)}`;
  const old = kept.get(key) as Promise<T> | undefined;
  if (old) { follow(old); kept.delete(key); kept.set(key, old); return old; }
  if (kept.size >= 60) kept.delete(kept.keys().next().value!);
  const p = run<T>(hash, xml, req);
  kept.set(key, p);
  // What failed or ran out of time may work the next time.
  p.then((r) => { const a = r as { error?: string; complete?: boolean } | null; if (a?.error || a?.complete === false) kept.delete(key); }, () => kept.delete(key));
  return p;
}
