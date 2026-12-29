import "server-only";
import { signedIn } from "./auth";
import { currentId, ensureDemo, listChoices, readSnapshot, upgradeSnapshot } from "./db";
import { decorate } from "./icons";
import type { Snapshot } from "./types";
const VERSION = 3;
/** A saved version with its pictures, if this person may see it. */
export async function open(id: number, user: string): Promise<Snapshot | null> {
  let snap = readSnapshot(id, user);
  if (snap && (snap.summary.version ?? 1) < VERSION) { await upgradeSnapshot(id).catch(() => {}); snap = readSnapshot(id, user); }
  return snap && { ...snap, summary: decorate(snap.summary) };
}
/** What a page should show: the version named by `id` (only Compare does that), or the build and version chosen in the list above every page. */
export async function current(id?: string) {
  const user = await signedIn();
  await ensureDemo();
  const snap = (id && await open(Number(id), user.id)) || await open(currentId(user.id) ?? 0, user.id), choices = listChoices(user.id);
  return { user, snap, choices };
}
