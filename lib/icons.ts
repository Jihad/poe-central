import "server-only";
import { createHash } from "node:crypto";
import type { Icons } from "./wiki";
import { newest, reference, type RefGem } from "./reference";
import type { Gem, Item, Node, Summary } from "./types";

const own = <T,>(o: Record<string, T>, k?: string): T | undefined => (k !== undefined && Object.hasOwn(o, k) ? o[k] : undefined);
const icons = () => newest<Icons>("icons.json");
/** The visitor's browser loads these from the wiki itself, because the wiki does not answer every server. The wiki keeps a picture under the first letters of its name's MD5. */
function url(file?: string): string | undefined {
  if (!file) return undefined;
  const u = file.replace(/ /g, "_"), n = u.charAt(0).toUpperCase() + u.slice(1), h = createHash("md5").update(n).digest("hex");
  return `https://www.poe2wiki.net/images/${h[0]}/${h.slice(0, 2)}/${encodeURIComponent(n)}`;
}

export function itemIcon(name?: string, base?: string, rarity?: string): string | undefined {
  const i = icons().items, plain = base?.replace(/^(Runeforged|Runemastered) /, "");
  return url(((rarity === "UNIQUE" || rarity === "RELIC" || !base) && name && own(i, name)?.[0]) || (base && own(i, base)?.[0]) || (plain && own(i, plain)?.[0]) || undefined);
}
/** A tier the wiki has no picture for yet looks like its siblings, so those are passed along as spares. */
export function gemIcon(name: string, support: boolean): string | undefined {
  const i = icons(), kin = name.replace(/ [IV]+$/, "");
  const files = [support ? undefined : own(i.skills, name), own(i.gems, name), ...(support ? [kin, `${kin} I`, `${kin} II`, `${kin} III`].map((n) => own(i.gems, n)) : [])].filter((f): f is string => !!f);
  return [...new Set(files)].slice(0, 3).map(url).join(" ") || undefined;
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
/** Adds pictures to an engine answer about supports or passives. The answer itself is shared, so it is not changed. */
export function decorateAnswer(cmd: string, from: { error?: string; options?: Opt[]; current?: Opt[] }) {
  const r = { ...from };
  const arr = (v?: Opt[]) => (Array.isArray(v) ? v : []);
  if (cmd === "supports") { const text = (v?: string[]) => (Array.isArray(v) ? v : []); r.options = arr(r.options).map((o) => ({ ...o, needs: text(o.needs), lines: text(o.lines), icon: gemIcon(o.name, true) })); r.current = arr(r.current).map((o) => ({ ...o, needs: text(o.needs), lines: text(o.lines), icon: gemIcon(o.name, true), description: gemInfo(o.name)?.description })); }
  if (cmd === "passives") r.options = arr(r.options).map((o) => ({ ...o, icon: nodeIcon(o.icon), path: (Array.isArray(o.path) ? o.path : []).map((p) => ({ ...p, icon: nodeIcon(p.icon) })) }));
  return r;
}
