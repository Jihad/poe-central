import "server-only";
import { signedIn } from "./auth";
import { currentId, ensureDemo, listBuilds, readSnapshot, upgradeSnapshot } from "./db";
import { decorate } from "./icons";
import type { Snapshot } from "./types";
const VERSION = 3;
/** A saved version with its pictures, if this person may see it. */
export async function open(id: number, user: string): Promise<Snapshot | null> {
  let snap = readSnapshot(id, user);
  if (snap && (snap.summary.version ?? 1) < VERSION) { await upgradeSnapshot(id).catch(() => {}); snap = readSnapshot(id, user); }
  return snap && { ...snap, summary: decorate(snap.summary) };
}
/** What a My Build page should show: the version in the address, or the newest one of the build in use. */
export async function current(id?: string) {
  const user = await signedIn();
  await ensureDemo();
  const snap = (id && await open(Number(id), user.id)) || await open(currentId(user.id) ?? 0, user.id), builds = listBuilds(user.id);
  return { user, snap, builds, options: [...builds.map((b) => ({ id: b.id, label: b.name, mine: b.mine })), ...(snap?.owner ? [{ id: snap.build, label: snap.name, mine: false, group: snap.owner }] : [])] };
}
