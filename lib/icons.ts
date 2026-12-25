import "server-only";
import type { Icons } from "./wiki";
import { load, reference, type RefGem } from "./reference";
import type { Gem, Item, Node, Summary } from "./types";

// Pictures are named by the wiki and served through /api/icon, which keeps a copy on disk.
const icons = (): Icons => { try { return load<Icons>("icons.json"); } catch { return { fetchedAt: "", items: {}, gems: {}, skills: {} }; } };
const url = (file?: string) => (file ? `/api/icon?f=${encodeURIComponent(file)}` : undefined);

export function itemIcon(name?: string, base?: string, rarity?: string): string | undefined {
  const i = icons().items, plain = base?.replace(/^(Runeforged|Runemastered) /, "");
  return url(((rarity === "UNIQUE" || rarity === "RELIC" || !base) && name && i[name]?.[0]) || (base && i[base]?.[0]) || (plain && i[plain]?.[0]) || undefined);
}
/** A tier the wiki has no picture for yet looks like its siblings, so those are passed along as spares. */
export function gemIcon(name: string, support: boolean): string | undefined {
  const i = icons(), kin = name.replace(/ [IV]+$/, "");
  const files = [support ? undefined : i.skills[name], i.gems[name], ...(support ? [kin, `${kin} I`, `${kin} II`, `${kin} III`].map((n) => i.gems[n]) : [])].filter((f): f is string => !!f);
  return files.length ? `/api/icon?${[...new Set(files)].slice(0, 3).map((f) => `f=${encodeURIComponent(f)}`).join("&")}` : undefined;
}
/** Passive pictures ship with the engine; scripts/tree-icons.mjs unpacks them. */
export const nodeIcon = (icon?: string) => (icon ? `/api/icon?n=${encodeURIComponent(icon.toLowerCase())}` : undefined);
export const portrait = (cls: string, ascendancy: string) => url(`${ascendancy === "None" ? cls : ascendancy} portrait.png`);

const g = globalThis as unknown as { __gems?: { from: RefGem[]; map: Map<string, RefGem> } };
export function gemInfo(name: string): RefGem | undefined {
  const from = reference().gems;
  if (g.__gems?.from !== from) g.__gems = { from, map: new Map(from.map((x) => [x.name, x])) };
  return g.__gems!.map.get(name);
}
const gem = (x: Gem): Gem => { const r = gemInfo(x.name); return { ...x, icon: gemIcon(x.name, x.support), description: r?.description, tags: r?.tagString, tier: r?.tier, lineage: r?.lineage }; };
const item = (i: Item): Item => ({ ...i, icon: i.name ? itemIcon(i.name, i.base, i.rarity) : undefined, runes: i.runes?.map((r) => ({ name: r.name, icon: itemIcon(r.name) })) });
const node = <T extends Node>(n: T): T => ({ ...n, icon: nodeIcon(n.icon) });

/** Adds pictures and descriptions to a stored build. They are looked up on every read, so a refreshed library shows at once. */
export const decorate = (s: Summary): Summary => ({ ...s, items: s.items.map(item), skills: s.skills.map((k) => ({ ...k, gems: k.gems.map(gem) })),
  notables: s.notables.map(node), keystones: s.keystones.map(node), small: (s.small ?? []).map(node) });

type Opt = { name: string; icon?: string; needs?: string[]; lines?: string[]; path?: { name: string; icon?: string }[] };
/** Adds pictures to an engine answer about supports or passives. */
export function decorateAnswer(cmd: string, r: { error?: string; options?: Opt[]; current?: Opt[] }) {
  const arr = (v?: Opt[]) => (Array.isArray(v) ? v : []);
  if (cmd === "supports") { const text = (v?: string[]) => (Array.isArray(v) ? v : []); r.options = arr(r.options).map((o) => ({ ...o, needs: text(o.needs), lines: text(o.lines), icon: gemIcon(o.name, true) })); r.current = arr(r.current).map((o) => ({ ...o, needs: text(o.needs), lines: text(o.lines), icon: gemIcon(o.name, true), description: gemInfo(o.name)?.description })); }
  if (cmd === "passives") r.options = arr(r.options).map((o) => ({ ...o, icon: nodeIcon(o.icon), path: (Array.isArray(o.path) ? o.path : []).map((p) => ({ ...p, icon: nodeIcon(p.icon) })) }));
  return r;
}
