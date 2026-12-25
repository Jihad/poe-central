import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { api } from "@/lib/api";
import { DATA, SAVED } from "@/lib/paths";
const g = globalThis as unknown as { __icons?: { active: number; wait: (() => void)[] } };
const line = (g.__icons ??= { active: 0, wait: [] });
/** At most four downloads at a time, so opening a big group does not flood poe.ninja. */
async function turn<T>(job: () => Promise<T>): Promise<T> {
  if (line.active >= 4) await new Promise<void>((r) => line.wait.push(r)); else line.active++;
  try { return await job(); } finally { const next = line.wait.shift(); if (next) next(); else line.active--; }
}
const dir = path.join(/*turbopackIgnore: true*/ SAVED, "icons");
/** Keeps price pictures on disk, so each one is downloaded once. */
async function picture(u: URL): Promise<Buffer> {
  const file = path.join(/*turbopackIgnore: true*/ dir, createHash("sha1").update(u.href).digest("hex") + ".webp"), kept = () => readFile(file).catch(() => null);
  return await kept() ?? turn(async () => {
    const again = await kept();
    if (again) return again;
    const r = await fetch(u, { headers: { "User-Agent": "poe-central-local/0.1 (personal hobby app)" }, signal: AbortSignal.timeout(10000), redirect: "error" });
    if (!r.ok || !r.headers.get("content-type")?.startsWith("image/")) throw new Error("Icon not available");
    const fresh = Buffer.from(await r.arrayBuffer());
    await mkdir(dir, { recursive: true }); await writeFile(file, fresh);
    return fresh;
  });
}
const send = (data: Buffer, type: string) => new Response(new Uint8Array(data), { headers: { "Content-Type": type, "Cache-Control": "public, max-age=604800", "X-Content-Type-Options": "nosniff" } });
/** n: a passive picture from the engine. u: a poe.ninja picture. */
export const GET = api(async (req) => {
  const q = new URL(req.url).searchParams, n = q.get("n");
  if (n) {
    if (!/^[\w '.()-]{1,120}$/.test(n) || n.includes("..")) throw new Error("Not a passive picture");
    return send(await readFile(path.join(/*turbopackIgnore: true*/ DATA, "nodes", `${n}.png`)).catch(() => { throw new Error("Icon not available"); }), "image/png");
  }
  const u = new URL(q.get("u") ?? "");
  if (u.protocol !== "https:" || u.hostname !== "assets.poe.ninja") throw new Error("Not an item icon");
  return send(await picture(u), "image/webp");
});
