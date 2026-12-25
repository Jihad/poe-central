import "server-only";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { LibraryItem } from "./classify";
import { DATA, SAVED } from "./paths";
import { fetchIcons, fetchLibrary } from "./wiki";

export type RefGem = { id: string; name: string; type: string; tagString: string; tags: string[]; tier: number; weapon?: string; str: number; dex: number; int: number; support: boolean; description: string; lineage: boolean };
export type Ref = {
  gems: RefGem[]; ascendancies: { class: string; name: string; nodes: { id: number; name: string; type: string; stats: string[]; icon?: string }[] }[];
  keywords: { id: string; name: string; description: string }[]; uniques: { kind: string; raw: string }[]; bases: { name: string; type: string; subType?: string; level?: number; hidden?: boolean; implicit?: string }[];
};
const cache = new Map<string, { at: number; value: unknown }>();
export function load<T>(file: string, dir = DATA): T {
  const p = path.join(/*turbopackIgnore: true*/ dir, file);
  const at = statSync(p).mtimeMs, hit = cache.get(p);
  if (hit?.at === at) return hit.value as T;
  const value = JSON.parse(readFileSync(p, "utf8")) as T;
  cache.set(p, { at, value });
  return value;
}
export const reference = () => load<Ref>("ref.json");
type Library = { fetchedAt: string; items: LibraryItem[] };
/** Facts from the wiki come with the app. An update made from the Currency atlas is kept next to the accounts and counts for as long as it is the newer one. */
export function newest<T extends { fetchedAt: string }>(file: string): T {
  const shipped = load<T>(file);
  try { const own = load<T>(file, SAVED); return own.fetchedAt > shipped.fetchedAt ? own : shipped; } catch { return shipped; }
}
export const library = () => newest<Library>("library.json");
export async function refreshLibrary() {
  const items = await fetchLibrary();
  writeFileSync(path.join(/*turbopackIgnore: true*/ SAVED, "library.json"), JSON.stringify({ fetchedAt: new Date().toISOString(), items }));
  // Pictures are a bonus: if the wiki refuses this part, the old names stay and the facts are still updated.
  await fetchIcons().then((icons) => writeFileSync(path.join(/*turbopackIgnore: true*/ SAVED, "icons.json"), JSON.stringify(icons))).catch(() => {});
  return items.length;
}

/** Supports with tier 0 that are not lineage gems are leftovers in the data: they cannot be obtained in 1.0. */
export const obtainable = (g: { support: boolean; tier: number; lineage: boolean }) => !g.support || g.lineage || g.tier > 0;
