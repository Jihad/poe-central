// Turns the engine's numbers about worn gear, runes and moved passives into what the Upgrades page says. No server code here, so it can be tested.
import { pct } from "./format.ts";
import type { Stats } from "./types";

export type Goal = "both" | "damage" | "defence";
export type Rollable = { id: string; type: "Prefix" | "Suffix"; level: number; group?: string; lines: string[]; wear: boolean };
export type GearAnswer = { before: Stats; level: number; skill: string; assumes: string[]; slots: { slot: string; rarity: string; type: string; without: Stats; lines: { text: string; mod?: string; scaled?: boolean; without?: Stats; unread?: boolean }[]; mods: Rollable[]; untested?: boolean; target?: { mods: string[]; after: Stats; value: number } }[] };
export type Tier = { tier: number; best: number; range: string };
export type Verdict = "first" | "improve" | "keep" | "judge";
export type GearLine = { text: string; dmg?: number; ehp?: number; unread?: boolean; tier?: Tier };
export type Piece = { slot: string; verdict: Verdict; why?: "unique" | "unread" | "damage" | "untested"; unique: boolean; dmg: number; ehp: number; find: string[]; loses: string[]; lines: GearLine[] };
export type GearView = { pieces: Piece[]; skill: string; assumes: string[] };

const arr = <T,>(v: T[] | undefined): T[] => (Array.isArray(v) ? v : []);
export const change = (after: Stats, before: Stats) => ({ dmg: pct(after.Damage, before.Damage), ehp: pct(after.TotalEHP, before.TotalEHP) });
/** The goal decides, but a gain that costs more than 5% of the other number has to make up for it. */
export const score = (c: { dmg: number; ehp: number }, g: Goal) => (g === "damage" ? c.dmg + Math.min(0, c.ehp + 5) : g === "defence" ? c.ehp + Math.min(0, c.dmg + 5) : c.dmg + c.ehp);

const template = (l: string) => l.replace(/\(-?[\d.]+-+[\d.]+\)/g, "#").replace(/\d+(\.\d+)?/g, "#").replace(/\+/g, "").toLowerCase().trim();
const ranges = (l: string) => [...l.matchAll(/\((-?[\d.]+)-(-?[\d.]+)\)|(\d+(?:\.\d+)?)/g)].map((m) => (m[3] ? [+m[3], +m[3]] : [+m[1], +m[2]]).sort((a, b) => a - b));
const kindOf = (m: Rollable) => `${m.type}|${m.lines.map(template).join("|")}`, strongest = (a: Rollable, b: Rollable) => b.level - a.level || a.id.localeCompare(b.id);
/** Which tier a worn modifier is: by its name when the import has it, else when exactly one modifier can explain the number. */
export function tierOf(text: string, mods: Rollable[], id?: string, scaled?: boolean): Tier | undefined {
  const named = id ? mods.find((m) => m.id === id) : undefined;
  if (named) { const list = mods.filter((m) => kindOf(m) === kindOf(named)).sort(strongest), best = list.findIndex((m) => m.wear); return best < 0 ? undefined : { tier: list.indexOf(named) + 1, best: best + 1, range: named.lines[0] }; }
  // A catalyst raises the number on the item, so it no longer says which tier it was.
  if (scaled) return undefined;
  const t = template(text), values = ranges(text).map((r) => r[0]);
  const kinds = new Map<string, Rollable[]>();
  for (const m of mods) if (m.lines.some((l) => template(l) === t)) { const k = kindOf(m); kinds.set(k, [...(kinds.get(k) ?? []), m]); }
  if (kinds.size !== 1) return undefined;
  const list = [...kinds.values()][0].sort(strongest);
  if (list[0].lines.length !== 1) return undefined;
  const fits = list.filter((m) => { const r = ranges(m.lines[0]); return r.length === values.length && r.every(([lo, hi], i) => values[i] >= lo && values[i] <= hi); }), at = fits.length === 1 ? list.indexOf(fits[0]) : -1, best = list.findIndex((m) => m.wear);
  return at < 0 || best < 0 ? undefined : { tier: at + 1, best: best + 1, range: list[at].lines[0] };
}

const KEEP: [string, string, string][] = [["EffectiveMovementSpeedMod", "movement speed", "speed"], ["FireResist", "fire resistance", "%"], ["ColdResist", "cold resistance", "%"], ["LightningResist", "lightning resistance", "%"], ["ChaosResist", "chaos resistance", "%"], ["Spirit", "Spirit", ""], ["Str", "Strength", ""], ["Dex", "Dexterity", ""], ["Int", "Intelligence", ""]];
/** What a replacement without these would take away from the character. */
export const loses = (before: Stats, after: Stats) => KEEP.flatMap(([k, name, unit]) => {
  const d = ((before[k] ?? 0) - (after[k] ?? 0)) * (unit === "speed" ? 100 : 1);
  // Attributes only matter while something needs them.
  if (/^(Str|Dex|Int)$/.test(k) && (after[`Req${k}`] ?? 0) <= (after[k] ?? 0)) return [];
  return d >= (unit ? 1 : 5) ? [`${Math.round(d)}${unit ? "%" : ""} ${name}`] : [];
});

export function gearView(a: GearAnswer): GearView {
  const pieces = arr(a.slots).map((s): Piece & { value: number } => {
    const unique = s.rarity === "UNIQUE" || s.rarity === "RELIC", t = s.target,
      why = unique ? "unique" as const : arr(s.lines).some((l) => l.unread) ? "unread" as const : s.slot === "Weapon 1" && !(a.before.Damage > 0) ? "damage" as const : !t || s.untested ? "untested" as const : undefined, c = t ? change(t.after, a.before) : { dmg: 0, ehp: 0 };
    return { slot: s.slot, unique, value: t?.value ?? 0, why, verdict: why ? "judge" : t!.value >= 4 ? "improve" : "keep", ...c, find: arr(t?.mods), loses: t ? loses(a.before, t.after) : [],
      lines: arr(s.lines).map((l) => { const w = l.without && change(a.before, l.without); return { text: l.text, unread: l.unread, dmg: w?.dmg, ehp: w?.ehp, tier: unique ? undefined : tierOf(l.text, arr(s.mods), l.mod, l.scaled) }; }) };
  });
  // Only what clearly stands out comes first, and never more than two: when everything is urgent, nothing is.
  const ranked = pieces.filter((p) => p.verdict === "improve" && Math.min(p.dmg, p.ehp) >= -5).sort((x, y) => y.value - x.value), middle = pieces.map((p) => p.value).sort((x, y) => x - y)[Math.floor(pieces.length / 2)] ?? 0;
  ranked.slice(0, 2).forEach((p, i) => { if (p.value >= 10 && (i === 0 || p.value >= Math.max(1.3 * middle, ranked[0].value * .7))) p.verdict = "first"; });
  const order: Verdict[] = ["first", "improve", "keep", "judge"];
  return { pieces: pieces.sort((x, y) => order.indexOf(x.verdict) - order.indexOf(y.verdict) || y.value - x.value).map(({ value: _, ...p }) => p), skill: a.skill, assumes: arr(a.assumes) };
}

type RawRune = { name: string; bound?: boolean; lines: string[]; without?: Stats };
type RawOption = { name: string; type: string; replaces: string; at: number; level?: number; limit?: number; lines: string[]; after: Stats };
export type RunesAnswer = { before: Stats; bonded: boolean; skill: string; assumes: string[]; slots: { slot: string; corrupted?: boolean; runes: RawRune[]; options: RawOption[] }[] };
export type RuneRow = { name: string; replaces: string; lines: string[]; dmg: number; ehp: number; when?: string; cost?: string; limit?: number; loses: string[]; icon?: string; price?: string };
export type RuneSlot = { slot: string; runes: { name: string; bound?: boolean; lines: string[]; dmg?: number; ehp?: number; icon?: string }[]; options: RuneRow[] };
export type RunesView = { slots: RuneSlot[]; skill: string; assumes: string[] };

/** Rune families come in four strengths; only the best one for this character is worth a row. */
const family = (n: string) => n.replace(/^(Lesser|Greater|Perfect) /, "");
/** Always there, though the wording looks like a condition: "+2 to Armour per 1 Spirit", "Chance to Block", "Hits against you". */
const ALWAYS = /\bper (second|level|strength|enemy|block chance|[\d.]+%? [\w ]+)|chance to block|(hits )?against you|\bfor each corrupted item equipped/gi;
const WHEN = /\b(against|while|when|if|on (kill|melee hit|hit|hitting|block|critical hit|taking|reaching)|recently|nearby|during|(low|full) (life|mana)|per|for each|for every|enemies (you|which)|rare or unique|after)\b|[\d.]+% (surpassing )?chance\b/i;
/** Lower is better for these, so "reduced" and "cannot" are good news. */
const GOOD = /on you\b|slowing potency|against you|(damage|penalty) (taken|while)|movement speed penalty|^cannot be|cannot evade|reduced (attribute|strength|dexterity|intelligence) requirement|reduced life regeneration rate/i;
const COST = /\b(less|reduced|lose|sacrifice|slower|no critical damage bonus|do not apply|instead)\b|^-|have -[\d.]+% to all elemental|bypasses|\+[\d.]+ \w+ requirement|^you take|^(iron reflexes|unwavering stance|pain attunement)$/i;
export const whenOf = (l: string) => WHEN.test(l.replace(ALWAYS, " "));
export const costOf = (l: string) => /bypasses|^enemies have no/i.test(l) ? /bypasses/i.test(l) : /enemies you curse|^-[\d.]+ physical damage taken/i.test(l) ? false : COST.test(l) && !GOOD.test(l);
const bare = (n: string) => n.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** The game files also hold runes that nobody can find. Those are missing from the wiki, or marked there as not dropping, and have no market price either. */
export function runeFilter(items: { name: string; enabled: boolean }[], priced: Iterable<string>): (name: string) => boolean {
  const known = new Set([...items.filter((i) => i.enabled).map((i) => i.name), ...priced].map(bare));
  return (name) => known.has(bare(name));
}
export function runesView(a: RunesAnswer): RunesView {
  return { skill: a.skill, assumes: arr(a.assumes), slots: arr(a.slots).map((s) => {
    const options: RuneRow[] = [];
    for (const o of arr(s.options)) {
      const lines = arr(o.lines), row: RuneRow = { name: o.name, replaces: o.replaces, lines, ...change(o.after, a.before), when: lines.find(whenOf), cost: lines.find(costOf), limit: o.limit, loses: loses(a.before, o.after) };
      if (Math.abs(row.dmg) < .05 && Math.abs(row.ehp) < .05) continue;
      options.push(row);
    }
    return { slot: s.slot, runes: arr(s.runes).map((r) => ({ name: r.name, bound: r.bound, lines: r.name === "None" ? [] : arr(r.lines), ...(r.without && change(a.before, r.without)) })), options };
  }) };
}
/** One row per kind of rune, best first: its best strength, in the socket where it costs least, which is an empty one when that is just as good. */
export function bestRunes(options: RuneRow[], goal: Goal): RuneRow[] {
  const best = new Map<string, RuneRow>();
  for (const row of options) {
    const k = family(row.name), old = best.get(k), more = old ? score(row, goal) - score(old, goal) : 1;
    if (more > .05 || (more > -.05 && row.replaces === "None" && old!.replaces !== "None")) best.set(k, row);
  }
  return [...best.values()].sort((a, b) => score(b, goal) - score(a, goal));
}

export type MovedNode = { id: number; name: string; type: string; icon?: string; stats: string[]; set?: number; choice?: boolean; near?: string };
export type RespecAnswer = { before: Stats; after?: Stats; refund?: MovedNode[]; take?: MovedNode[]; tested: number; complete: boolean; level: number; skill: string; assumes: string[]; sets?: boolean; kept: { quiet: MovedNode[]; waiting: MovedNode[]; unread: MovedNode[] } };
// Gold for one refunded point, as the community wiki lists it. In between it is estimated, and not yet confirmed for patch 1.0.
const GOLD: [number, number][] = [[10, 98], [30, 470], [90, 5081], [95, 7383], [100, 10129]];
export function refundGold(level: number, points: number): number {
  const i = Math.max(1, GOLD.findIndex(([l]) => level <= l)), [l0, g0] = GOLD[i - 1], [l1, g1] = GOLD[i], one = Math.exp(Math.log(g0) + (Math.log(g1) - Math.log(g0)) * Math.max(0, (level - l0) / (l1 - l0))), all = one * points, step = all > 10000 ? 1000 : 100;
  return Math.max(step, Math.round(all / step) * step);
}
