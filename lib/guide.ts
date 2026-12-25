// Reads the game's own build guide files (.build, or a .zip with several) and compares one with a character.
// Reading the files started from Path of Assistant's build_guide.py (MIT, see NOTICE.md); the comparison is stricter: it only judges what the game can roll.
import { inflateRawSync } from "node:zlib";
import type { Item, Summary } from "./types";

type Levels = [number, number];
export type Slot = { slot: string; unique: string; base: string; wants: string[]; notes: string[]; example: boolean; levels: Levels };
export type Stage = { name: string; author: string; link: string; description: string; ascendancy: string; passives: { id: string; levels: Levels }[]; skills: { id: string; levels: Levels; note: string; supports: { id: string; levels: Levels }[] }[]; slots: Slot[] };
export type Guide = { name: string; stages: Stage[] };

const MAX_FILE = 2_000_000, MAX_ALL = 10_000_000, MAX_STAGES = 40;
const text = (v: unknown, max = 4000) => (typeof v === "string" ? v.slice(0, max) : "");
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v.slice(0, 1000) : []);
const obj = (v: unknown) => (typeof v === "string" ? { id: v } : v && typeof v === "object" ? v : {}) as Record<string, unknown>;
const levels = (v: unknown): Levels => (typeof v === "number" ? [v, 100] : Array.isArray(v) && typeof v[0] === "number" ? [v[0], typeof v[1] === "number" ? v[1] : 100] : [0, 100]);
/** The files use <red>{words} for colours. */
const plain = (v: unknown) => { let s = text(v).replace(/\r/g, "").replace(/\u00a0/g, " "); for (let i = 0; i < 5; i++) s = s.replace(/<[^<>{}]*>\s*\{([^{}]*)\}/g, "$1"); return s.replace(/<[^<>{}]*>\s*\{|[{}]/g, ""); };

const SLOTS = new Map<string, string[]>(Object.entries({ weapon1: ["Weapon 1"], offhand1: ["Weapon 2"], weapon2: ["Weapon 1 Swap"], offhand2: ["Weapon 2 Swap"], helm1: ["Helmet"], bodyarmour1: ["Body Armour"], gloves1: ["Gloves"], boots1: ["Boots"], belt1: ["Belt"], amulet1: ["Amulet"], ring1: ["Ring 1"], ring2: ["Ring 2"], ring3: ["Ring 3"], flask1: ["Flask 1", "Flask 2"], flask2: ["Flask 2"], charm1: ["Charm 1", "Charm 2", "Charm 3"], charm2: ["Charm 2"], charm3: ["Charm 3"] }));
const NUMBERED = /^\d+\s*[.)]\s+(.+)$/, MOD = /^([+-]?\d+(\.\d+)?%?\s|(Adds|Gain|Regenerate|Leech|Leeches)\s)/i, RULE = /^[-_=–—\s]+$/;
/** The base, what is asked for and everything else, from an author's free text. */
export function readAdvice(raw: unknown): Pick<Slot, "base" | "wants" | "notes" | "example"> {
  const lines = plain(raw).split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l && !RULE.test(l)), wants: string[] = [], notes: string[] = [];
  let base = "";
  lines.forEach((l, i) => {
    const n = NUMBERED.exec(l);
    if (n) wants.push(n[1]);
    else if (MOD.test(l)) wants.push(l);
    // A short first line with a list below it is the base, as in "Pearl Ring".
    else if (i === 0 && l.length < 50 && lines[1] && (NUMBERED.test(lines[1]) || MOD.test(lines[1])) && !/priorit|stats?\b|[:.]$/i.test(l)) base = l;
    else notes.push(l);
  });
  return { base, wants: wants.slice(0, 20), notes: notes.slice(0, 20), example: wants.length > 1 && wants.every((w) => /\d/.test(w)) };
}
function readStage(d: Record<string, unknown>, file: string): Stage {
  const slots: Slot[] = [];
  for (const x of list(d.inventory_slots).map(obj)) {
    const places = SLOTS.get(text(x.inventory_id).toLowerCase().replace(/[^a-z0-9]/g, ""));
    if (!places) continue;
    const s = { slot: places[Math.min(Math.max(0, Math.trunc(Number(x.slot_x)) || 0), places.length - 1)], unique: text(x.unique_name, 100).trim(), levels: levels(x.level_interval), ...readAdvice(x.additional_text) };
    if (s.unique || s.base || s.wants.length || s.notes.length) slots.push(s);
  }
  const ids = (v: unknown) => list(v).map(obj).filter((x) => text(x.id)).map((x) => ({ id: text(x.id, 200), levels: levels(x.level_interval) }));
  const link = text(d.link, 500);
  return { name: plain(d.name).trim().slice(0, 120) || file.replace(/^.*\//, "").replace(/\.\w+$/, "").slice(0, 120) || "Guide", author: plain(d.author).slice(0, 80), link: /^https:\/\//.test(link) ? link : "", description: plain(d.description), ascendancy: text(d.ascendancy, 60), passives: ids(d.passives),
    skills: list(d.skills).slice(0, 60).map(obj).filter((x) => text(x.id)).map((x) => ({ id: text(x.id, 200), levels: levels(x.level_interval), note: plain(x.additional_text), supports: ids(x.support_skills).slice(0, 10) })), slots };
}
/** The .build files in a zip, read from its table of contents. Only memory is used, so names and paths in it do no harm. */
function unzip(b: Buffer): { name: string; data: Buffer }[] {
  const bad = () => new Error("I could not open that .zip. Unpack it and add one of the .build files inside instead."), out: { name: string; data: Buffer }[] = [];
  let end = b.length - 22;
  while (end >= 0 && end > b.length - 66_000 && b.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0 || b.readUInt32LE(end) !== 0x06054b50) throw bad();
  try {
    let at = b.readUInt32LE(end + 16), total = 0;
    for (let i = b.readUInt16LE(end + 10); i > 0 && out.length < MAX_STAGES; i--) {
      if (b.readUInt32LE(at) !== 0x02014b50) throw bad();
      const how = b.readUInt16LE(at + 10), size = b.readUInt32LE(at + 20), n = b.readUInt16LE(at + 28), name = b.toString("utf8", at + 46, at + 46 + n), local = b.readUInt32LE(at + 42);
      at += 46 + n + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32);
      if (!/\.(build|json)$/i.test(name) || /(^|\/)(__MACOSX|\._)/.test(name)) continue;
      const from = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28), data = b.subarray(from, from + size);
      const file = how === 0 && size <= MAX_FILE ? data : how === 8 ? inflateRawSync(data, { maxOutputLength: MAX_FILE }) : null;
      if (!file) continue;
      if ((total += file.length) > MAX_ALL) throw bad();
      out.push({ name, data: file });
    }
  } catch { throw bad(); }
  return out;
}
export function readGuide(file: string, b: Buffer): Guide {
  if (b.length > 3_500_000) throw new Error("That file is too large to be a build guide.");
  const zip = b.length > 4 && b.readUInt32LE(0) === 0x04034b50, files = zip ? unzip(b) : [{ name: file, data: b }], stages: Stage[] = [];
  for (const f of files) {
    let d: unknown;
    try { d = JSON.parse(f.data.toString("utf8").replace(/^\ufeff/, "")); } catch { if (zip) continue; throw new Error("That is not a build guide file. Use the .build file, or the .zip, that the guide site gives you."); }
    if (d && typeof d === "object" && ["passives", "skills", "inventory_slots"].some((k) => Array.isArray((d as Record<string, unknown>)[k]))) stages.push(readStage(d as Record<string, unknown>, f.name));
  }
  if (!stages.length) throw new Error(zip ? "There is no build guide in that .zip." : "That file has no items, skills or passives in it, so there is nothing to compare.");
  // "Endgame Setup - [1.0] Guide title": the shared title is the guide, the rest names the stage.
  const title = file.replace(/^.*\//, "").replace(/\.\w+$/, "").trim().slice(0, 120);
  return { name: stages.length === 1 ? stages[0].name : title || stages[0].name, stages: stages.slice(0, MAX_STAGES) };
}
/** The levels in a stage's name, such as "lvl 28-40", else a guess from "act 2", "early" or "endgame". */
export function suggestStage(g: Guide, level: number): number {
  const range = g.stages.map((s) => { const m = /\b(?:lvl|lv|levels?)\.?\s*(\d+)(?:\s*[-–]\s*(\d+))?/i.exec(s.name); return m ? [+m[1], +(m[2] ?? 100)] : null; });
  const hit = range.findLastIndex((r) => !!r && r[0] <= level && level <= r[1]);
  if (hit >= 0) return hit;
  const want = level < 65 ? /level|campaign|act\b/i : level < 85 ? /early|start|basic|budget|maps/i : /endgame|end game|late|final/i, at = g.stages.findIndex((s) => want.test(s.name));
  return at >= 0 ? at : 0;
}

export type Have = "have" | "lower" | "missing" | "unknown";
const numbers = (l: string) => (l.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
/** A modifier without its numbers: "+38% to Fire Resistance" and "+12% to Fire Resistance" are the same kind. */
export const kind = (l: string) => l.toLowerCase().replace(/\([^)]*\)/g, "#").replace(/\d+(?:\.\d+)?/g, "#").replace(/[+]/g, "").replace(/\s+/g, " ").trim();
const ALIAS = new Map(Object.entries({ health: "life", hp: "life", es: "energy shield", ms: "movement speed", res: "resistance", resist: "resistance", resists: "resistance", resistances: "resistance", crit: "critical", armor: "armour", str: "strength", dex: "dexterity", int: "intelligence", dmg: "damage", phys: "physical", regen: "regeneration", attributes: "attribute", requirements: "requirement" }));
const FILLER = new Set("a an the to of and increased maximum max flat high highest higher more much as possible rating with your you on for good any some rate".split(" "));
/** Different names for the same thing, in guides and in the game. */
const PHRASES: [RegExp, string][] = [[/rarity of items( found)?|item rarity/g, "rarity"], [/crit(ical)?( hit| strike)? chance/g, "critical chance"], [/crit(ical)?( hit| strike)? (damage|dmg|multiplier|multi)( bonus)?/g, "critical damage"], [/\ball (?=res)/g, "all elemental "]];
const phrase = (l: string) => PHRASES.reduce((s, [from, to]) => s.replace(from, to), l.toLowerCase());
/** One modifier can grant several things: "+12% to Fire and Cold Resistances" is both resistances. */
export function parts(l: string): string[] {
  const n = /^[^a-z]*/i.exec(l)?.[0] ?? "", out = [l], each = (list: string, rest: string) => { for (const x of list.split(/,\s*|\s+and\s+/i)) if (x) out.push(`${n}${rest.replace("@", x.trim())}`); };
  let m: RegExpExecArray | null;
  if (/to all elemental resistances$/i.test(l)) each("Fire, Cold and Lightning", "to @ Resistance");
  else if ((m = /to (\w+ and \w+) resistances?$/i.exec(l))) each(m[1], "to @ Resistance");
  else if (/to all attributes$/i.test(l)) each("Strength, Dexterity and Intelligence", "to @");
  else if ((m = /to ((?:strength|dexterity|intelligence) and \w+)$/i.exec(l))) each(m[1], "to @");
  else if ((m = /increased ((?:armour|evasion)(?:, evasion)? and (?:evasion|energy shield))(?: rating)?$/i.exec(l))) each(m[1], "increased @");
  return out;
}
/** The words that matter in a wish such as "Increased Movement Speed", in any order. */
const words = (l: string) => [...new Set(phrase(l).replace(/[^a-z\s]/g, " ").split(/\s+/).flatMap((w) => (ALIAS.get(w) ?? w).split(" ")).filter((w) => w && !FILLER.has(w)))].sort().join(" ");
export type Vocabulary = { kinds: Set<string>; words: Set<string>; percent: Set<string> };
export const vocabulary = (l: string[]): Vocabulary => ({ kinds: new Set(l.map(kind)), words: new Set(l.map(words)), percent: new Set(l.filter((x) => /increased/i.test(x)).map(words)) });
/** Is this wish on the item? Only answered when it is a modifier the game can roll; anything else is for the reader. */
export function checkWish(wish: string, worn: string[], v: Vocabulary): Have {
  const mods = worn.flatMap(parts), exact = v.kinds.has(kind(wish)), w = words(wish);
  let same = exact ? mods.filter((m) => kind(m) === kind(wish)) : w && v.words.has(w) ? mods.filter((m) => words(m) === w) : null;
  // "+80 to Energy Shield" is not "80% increased Energy Shield". Guides say "increased" for both, so without a % there is no telling.
  if (same?.length && !exact && v.percent.has(w)) {
    const more = same.filter((m) => /increased/i.test(m));
    if (/%/.test(wish)) same = more; else if (/increased/i.test(wish) && !more.length) return "unknown";
  }
  if (!same) return "unknown";
  if (!same.length) return "missing";
  // "30-35%" asks for 30.
  const need = numbers(wish.replace(/(\d+(?:\.\d+)?)\s*[-–]\s*\d+(?:\.\d+)?/g, "$1")).reduce((a, b) => a + b, 0), got = same.flatMap(numbers).reduce((a, b) => a + b, 0);
  return need > got ? "lower" : "have";
}

export type Found = { passives: Record<string, { id: number; name: string; type: string; icon?: string; stats: string[]; ascendancy?: string; have: boolean; dist?: number }>; gems: Record<string, { name: string; support: boolean; family?: string; tier?: number }>; vocabulary: string[]; ascendancy?: string };
export type Row = { name: string; state: Have; note?: string; icon?: string; base?: string };
export type SlotView = { slot: string; wearing?: string; base: string; example: boolean; unique?: Row; from?: number; wants: Row[]; notes: string[] };
export type GuideView = { slots: SlotView[]; skills: (Row & { supports: Row[]; from?: number; text: string })[]; passives: (Found["passives"][string] & { state: Have })[]; small: { have: number; of: number }; later: number; unknownPassives: number; ascendancy?: string; counts: { have: number; of: number } };
/** The ids come from a file, so only what the engine really answered counts. */
const own = <T,>(o: Record<string, T>, k: string): T | undefined => (Object.hasOwn(o, k) ? o[k] : undefined);
const plainName = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, "").trim();
export const ids = (s: Stage) => ({ passives: s.passives.map((p) => p.id), gems: s.skills.flatMap((k) => [k.id, ...k.supports.map((x) => x.id)]), ascendancy: s.ascendancy || undefined });

/** What applies at a level; when a file covers none of it, everything counts. */
const at = <T extends { levels: Levels }>(l: T[], level: number) => { const now = l.filter((x) => x.levels[0] <= level && level <= x.levels[1]); return now.length ? now : l; };
export function compareGuide(stage: Stage, b: Summary, f: Found): GuideView {
  const v = vocabulary(f.vocabulary), worn = new Map(b.items.map((i) => [i.slot, i]));
  const names = (i?: Item) => plainName(i?.name ?? ""), all = b.items.filter((i) => i.rarity === "UNIQUE" || i.rarity === "RELIC").map(names);
  // One entry per place: the one for this level, else the next one that comes.
  const bySlot = new Map<string, Slot[]>();
  for (const s of stage.slots) bySlot.set(s.slot, [...(bySlot.get(s.slot) ?? []), s]);
  const chosen = [...bySlot.values()].map((l) => l.filter((s) => s.levels[0] <= b.level && b.level <= s.levels[1]).at(-1) ?? l.filter((s) => s.levels[0] > b.level).sort((x, y) => x.levels[0] - y.levels[0])[0] ?? l.at(-1)!);
  // Rings can be worn either way round.
  const rings = chosen.filter((s) => /^Ring [12]$/.test(s.slot)), swapped = new Map<string, string>();
  const fit = (s: Slot, slot: string) => { const i = worn.get(slot); return s.unique ? (names(i) === plainName(s.unique) ? 100 : 0) : s.wants.filter((w) => ["have", "lower"].includes(checkWish(w, (i?.mods ?? []).map((m) => m.text), v))).length; };
  if (rings.length === 2 && fit(rings[0], "Ring 2") + fit(rings[1], "Ring 1") > fit(rings[0], rings[0].slot) + fit(rings[1], rings[1].slot)) { swapped.set(rings[0].slot, "Ring 2"); swapped.set(rings[1].slot, "Ring 1"); }
  const slots = chosen.map((s): SlotView => {
    const place = swapped.get(s.slot) ?? s.slot, item = worn.get(place), mods = (item?.mods ?? []).filter((m) => m.kind !== "rune").map((m) => m.text);
    const any = s.unique && all.includes(plainName(s.unique));
    return { slot: place, wearing: item?.name, base: s.base, example: s.example, from: s.levels[0] > b.level ? s.levels[0] : undefined, notes: s.notes, unique: s.unique ? { name: s.unique, state: any ? "have" : "missing" } : undefined,
      wants: s.wants.map((w) => ({ name: w, state: checkWish(w, mods, v) })) };
  });
  const used = b.skills.filter((k) => k.enabled).map((k) => ({ act: k.gems.filter((g) => !g.support && g.enabled).map((g) => plainName(g.name)), sup: k.gems.filter((g) => g.support && g.enabled).map((g) => plainName(g.name)) }));
  const tier = (n: string) => n.replace(/ (i|ii|iii|iv|v)$/, ""), lateSkills = stage.skills.filter((k) => k.levels[0] > b.level).length;
  const skills = at(stage.skills, b.level).map((k) => {
    const g = own(f.gems, k.id), name = g?.name ?? "", mine = used.filter((u) => u.act.includes(plainName(name))), sup = mine.flatMap((u) => u.sup);
    return { name: name || k.id.replace(/^.*\/(SkillGem)?/, "").replace(/([a-z])([A-Z])/g, "$1 $2"), state: (!g ? "unknown" : mine.length ? "have" : "missing") as Have, text: k.note,
      supports: at(k.supports, b.level).map((x): Row => { const s = own(f.gems, x.id), n = plainName(s?.name ?? ""); return { name: s?.name ?? "A gem this version does not know", state: !s ? "unknown" : sup.includes(n) ? "have" : sup.some((o) => tier(o) === tier(n)) ? "lower" : "missing", note: sup.some((o) => tier(o) === tier(n)) && !sup.includes(n) ? "another tier" : undefined }; }) };
  });
  const nodes = at(stage.passives, b.level), known = [...new Map(nodes.map((p) => [p.id, own(f.passives, p.id)])).values()].filter((n) => !!n), big = known.filter((n) => n.type === "Notable" || n.type === "Keystone"), small = known.filter((n) => n.type === "Normal");
  const judged = [...slots.flatMap((s) => [...(s.unique ? [s.unique] : []), ...s.wants]), ...skills.flatMap((k) => [k, ...k.supports])].map((r) => r.state).filter((s) => s !== "unknown");
  return { slots, skills, passives: big.map((n) => ({ ...n, state: (n.have ? "have" : "missing") as Have })).sort((x, y) => (x.dist ?? 999) - (y.dist ?? 999) || x.name.localeCompare(y.name)), small: { have: small.filter((n) => n.have).length, of: small.length },
    later: lateSkills, unknownPassives: nodes.filter((p) => !own(f.passives, p.id)).length, ascendancy: f.ascendancy, counts: { have: judged.filter((s) => s !== "missing").length + big.filter((n) => n.have).length, of: judged.length + big.length } };
}
