import "server-only";
import { createHash } from "node:crypto";
import { getXml } from "./db";
import { run } from "./engine";
import { loop, resource, resources, setsUp, steps, touches, ways, wearables, type Resource, type Role, type Row, type Text, type Texts } from "./how";
import { decorate, gemIcon, itemIcon, nodeIcon } from "./icons";
import { reference } from "./reference";
import type { Snapshot } from "./types";

/** One line on the page: a picture, a name, where it is, and the sentence or number that earns it its place. */
export type View = { kind: Text["kind"]; name: string; icon?: string; place: string; line: string; lines: string[]; desc?: string; dist?: number; also?: number; link?: string; value?: number; share?: number; note?: string };
export type Group = { title: string; hint?: string; unit?: string; have: View[]; could: View[]; more?: number };
export type Subject = { key: string; name: string; icon?: string; main?: boolean };
export type TextPart = {
  skills: Subject[]; resources: Subject[]; subject: Subject & { kind: "skill" | "loop" | "measured"; missing?: boolean; rule?: string; desc?: string; lines?: string[]; user?: Subject[] };
  steps: { title: string; quote?: string; link?: string; who: View[] }[]; loops: { key: string; name: string; rule: string; method: string[]; caution?: string; groups: Group[] }[];
  gives: { title: string; line?: string; who: View[] }[]; uses: { key: string; name: string; rows: View[] }[];
};
export type NumberPart = { skill: string; damage: number; minion?: boolean; rows: View[]; drags: View[]; sometimes: View[]; unread: View[]; impale?: boolean; groups: Group[]; mana?: { skill: string; pool: number; cost: number; regen: number; leech: number } ; totals?: { name: string; value: number }[] };

const arr = <T,>(v: T[] | undefined): T[] => (Array.isArray(v) ? v : []);
export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const MEASURED = [["mana", "Mana"], ["life", "Life"], ["energy-shield", "Energy Shield"], ["spirit", "Spirit"]] as const;

type Fig = Record<string, number>;
type Test = Omit<Text, "id"> & { id?: number; count?: number; unread?: boolean; after?: Fig; from?: Fig; when?: { label: string; base: Fig; after: Fig }; needs: string[] };
type Without = { before: Fig & { minion?: boolean }; skill: string; rows: Test[] };
type ManaRow = Text & { after: Fig; flow: number; replaces?: string; family?: string; item?: string };

// The engine answers the same question the same way, so each answer is kept until the build changes.
const g = globalThis as unknown as { __how?: Map<string, Promise<unknown>> };
const kept = (g.__how ??= new Map());
function ask<T>(id: number, req: Record<string, unknown>): Promise<T> {
  const xml = getXml(id);
  if (!xml) throw new Error("That build no longer exists");
  const hash = createHash("sha1").update(xml).digest("hex"), key = `${hash}|${JSON.stringify(req)}`;
  let p = kept.get(key) as Promise<T> | undefined;
  if (!p) {
    if (kept.size > 60) kept.clear();
    p = run<T>(hash, xml, req); kept.set(key, p); p.catch(() => kept.delete(key));
  }
  return p;
}
async function texts(id: number): Promise<Texts> {
  const b = await ask<Texts>(id, { cmd: "texts" });
  return { ...b, weapons: arr(b.weapons), texts: [...b.texts.map((t) => ({ ...t, lines: arr(t.lines), fits: t.fits ? arr(t.fits) : undefined, slots: t.slots ? arr(t.slots) : undefined })), ...wearables(reference())] };
}

const slotName = (s = "") => s.replace(/^Weapon (\d) Swap$/, "Weapon $1, set 2").replace(/^Jewel \d+$/, "Jewel");
const and = (l: string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} or ${l[l.length - 1]}`);
const slotsOf = (l: string[]) => and([...new Set(l.map((s) => slotName(s).replace(/ \d/, "").replace(", set", " in set").toLowerCase()))]);
function picture(t: Pick<Text, "kind" | "name" | "part" | "icon" | "base" | "rarity">): string | undefined {
  if (t.kind === "skill" || t.kind === "support") return gemIcon(t.part ?? t.name, t.kind === "support");
  if (t.kind === "passive") return nodeIcon(t.icon);
  if (t.kind === "rune") return itemIcon(t.name);
  if (t.kind === "unique") return itemIcon(t.name, t.base, "UNIQUE");
  return t.kind === "affix" ? undefined : itemIcon(t.name, t.kind === "base" ? t.name : t.base, t.rarity);
}
function place(t: Text): string {
  switch (t.kind) {
    case "support": return t.used ? `Support on ${t.on}` : t.lineage ? "Lineage support" : "Support gem";
    case "skill": return t.part && t.part !== t.name ? `Part of ${t.part}` : t.used ? "Skill" : "Skill gem";
    case "passive": return t.used ? (t.asc ? t.asc : "Passive") : `${t.type === "Normal" ? "Small passive" : t.type ?? "Passive"}, ${t.dist} point${t.dist === 1 ? "" : "s"} away`;
    case "item": return slotName(t.slot);
    case "affix": return `Can roll on your ${slotsOf(arr(t.slots))}`;
    case "rune": return `Goes in your ${slotsOf(arr(t.slots))}`;
    case "unique": return `Unique ${t.base ?? t.type}${t.level ? `, level ${t.level}` : ""}`;
    case "base": return `${t.type} base${t.level ? `, level ${t.level}` : ""}`;
  }
}
const label = (t: Text) => (t.kind === "affix" ? "Item modifier" : t.name);
const view = (x: { line: string; from: Text; also?: number }): View => ({ kind: x.from.kind, name: label(x.from), icon: picture(x.from), place: place(x.from), line: x.line, lines: x.from.lines, desc: x.from.desc, note: x.from.kind === "item" && /Swap/.test(x.from.slot ?? "") ? "Only counts for skills used with weapon set 2" : undefined, dist: x.from.used ? undefined : x.from.dist, also: x.also && x.also > 1 ? x.also : undefined, link: x.from.used && (x.from.kind === "skill" || x.from.kind === "support") ? slug(x.from.part ?? x.from.on ?? x.from.name) : undefined });
const first = (t: Text) => view({ line: arr(t.lines)[0] ?? "", from: t });

const TITLES: Partial<Record<Role, (n: string) => string>> = { gain: (n) => `Gives ${n}`, rate: (n) => `More ${n} from every source`, cap: (n) => `Higher maximum ${n}`, keep: (n) => `Makes ${n} last`, against: (n) => `Works against ${n}`, spend: (n) => `Spends ${n}`, payoff: (n) => `Gets better with ${n}` };
const MAX = 6;
function loopView(b: Texts, r: Resource, skill?: Text) {
  const l = loop(b, r, reference().keywords, skill);
  return { key: r.id, name: r.name, rule: l.rule, method: r.own ? l.method : ways(r, reference().keywords), caution: l.caution, users: l.skills,
    groups: l.groups.map((x): Group => {
      // A few of each kind, so one long list of passives does not hide the rune next to it.
      const seen: Record<string, number> = {}, could = x.could.filter((c) => (seen[c.from.kind] = (seen[c.from.kind] ?? 0) + 1) <= 3);
      return { title: TITLES[x.role]!(r.name), have: x.have.map(view), could: could.map(view), more: x.could.length - could.length || undefined };
    }) };
}

/** Subjects of a build: its skills, main one first, then the resources it deals with. */
function subjects(snap: Snapshot, b: Texts) {
  const s = decorate(snap.summary), seen = new Set<string>();
  const skills = [...s.skills].filter((k) => k.enabled).sort((x, y) => Number(y.index === s.mainGroup) - Number(x.index === s.mainGroup) || y.gems.length - x.gems.length).flatMap((k) => k.gems.filter((x) => !x.support && x.enabled).map((x) => ({ key: slug(x.name), name: x.name, icon: x.icon, main: k.index === s.mainGroup, group: k.index })))
    .filter((k) => b.texts.some((t) => t.used && t.kind === "skill" && (t.name === k.name || t.part === k.name)) && !seen.has(k.key) && seen.add(k.key));
  const loops = resources(b);
  return { skills, loops, resources: [...loops.map((r) => ({ key: r.id, name: r.name })), ...MEASURED.filter(([, n]) => (s.stats[n.replace(" ", "")] ?? 0) > 0).map(([key, name]) => ({ key, name }))] };
}

export async function textPart(snap: Snapshot, of: string): Promise<TextPart> {
  const b = await texts(snap.id), rules = reference().keywords, all = subjects(snap, b);
  const strip = { skills: all.skills.map(({ key, name, icon, main }) => ({ key, name, icon, main })), resources: all.resources };
  const measured = MEASURED.find(([k]) => k === of), res = all.loops.find((r) => r.id === of);
  if (measured || res) {
    const l = res && loopView(b, res), key = measured?.[0] ?? res!.id;
    const rule = l?.rule || rules.find((k) => k.name === measured?.[1])?.description.replace(/\[[^\]|]+\|([^\]]+)\]/g, "$1").replace(/[[\]]/g, "");
    // A resource that one skill needs is best explained by that skill's own steps.
    const user = l?.users.find((u) => steps(b, u, rules).length);
    return { ...strip, subject: { key, name: measured?.[1] ?? res!.name, kind: res ? "loop" : "measured", rule, user: l?.users.map((u) => ({ key: slug(u.part ?? u.name), name: u.name, icon: gemIcon(u.part ?? u.name, false) })) },
      steps: res?.own && user ? stepView(b, user) : [], loops: l ? [l] : [], gives: [], uses: [] };
  }
  const pick = all.skills.find((k) => k.key === of) ?? all.skills[0];
  if (!pick) throw new Error("This build has no active skill to explain.");
  const skill = b.texts.find((t) => t.used && t.kind === "skill" && !t.part && t.group === pick.group && t.name === pick.name) ?? b.texts.find((t) => t.used && t.kind === "skill" && t.group === pick.group)!;
  const chain = steps(b, skill, rules), loops: TextPart["loops"] = [];
  for (const s of [...chain].reverse()) { const r = s.resource && resource(s.resource); if (r && !loops.some((l) => l.key === r.id)) loops.push(loopView(b, r, skill)); }
  for (const l of loops) l.method = []; // the steps already say it
  for (const l of loops.slice(1)) l.groups = l.groups.filter((x) => !/^(?:Spends|Gets better)/.test(x.title)); // on this page only the way in matters
  return { ...strip, subject: { key: pick.key, name: pick.name, icon: pick.icon, main: pick.main, kind: "skill", missing: !!of && pick.key !== of, desc: skill.desc, lines: skill.lines },
    steps: chain.length ? stepView(b, skill) : [], loops,
    gives: setsUp(b, skill, rules).map((x) => ({ title: x.title, line: x.line, who: x.who.map(view) })),
    uses: touches(b, skill).filter((x) => !loops.some((l) => l.key === x.resource.id)).map((x) => ({ key: x.resource.id, name: x.resource.name, rows: x.rows.map(view) })) };
}
const stepView = (b: Texts, skill: Text): TextPart["steps"] => steps(b, skill, reference().keywords).map((s) => ({ title: s.title, quote: s.quote, link: s.resource, who: s.who.map((t: Text) => (t.kind === "support" ? { ...first(t) } : first(t.part ? { ...t, name: t.part, part: undefined } : t))) }));

const testView = (t: Test, value: number, share?: number, note?: string, about?: RegExp): View => ({ ...view({ line: (t.kind === "skill" && t.desc?.split(/(?<=\.) /)[0]) || (about && arr(t.lines).find((l) => about.test(l))) || arr(t.lines).join(", "), from: { ...t, used: true, id: undefined } as Text }), value, share, note, also: t.count && t.count > 1 ? t.count : undefined });

/** Groups of a measured resource: which figure, whether more is better, and which lines explain it. */
const FIGURES: Record<string, { key: string; title: string; unit: string; less?: boolean; about: RegExp; only?: boolean }[]> = {
  mana: [
    { key: "ManaRegenRecovery", title: "Refills mana", unit: "a second", about: /Mana Regen|Mana Recovery|Intelligence|Mana/ },
    { key: "ManaLeechGainRate", title: "Leeches mana", unit: "a second", about: /Leech/, only: true },
    { key: "ManaPerSecondCost", title: "Lowers the cost", unit: "a second", less: true, about: /Cost/ },
    { key: "ManaUnreserved", title: "Bigger pool", unit: "", about: /Mana|Intelligence/ }],
  life: [{ key: "Life", title: "Gives life", unit: "", about: /Life|Strength/ }],
  "energy-shield": [{ key: "EnergyShield", title: "Gives energy shield", unit: "", about: /Energy Shield|Intelligence/ }],
  spirit: [{ key: "Spirit", title: "Gives Spirit", unit: "", about: /Spirit/ }, { key: "SpiritUnreserved", title: "Uses Spirit", unit: "", less: true, about: /./ }],
};
function measuredGroups(d: Without, of: string): Group[] {
  return (FIGURES[of] ?? []).map((f) => {
    const rows = arr(d.rows).flatMap((t) => {
      if (!t.after) return [];
      const base = t.from ?? d.before, change = (base[f.key] ?? 0) - (t.after[f.key] ?? 0), gain = f.less ? -change : change;
      return gain > 0.05 && (!f.only || arr(t.lines).some((l) => f.about.test(l))) ? [f.key === "SpiritUnreserved" ? { ...testView(t, gain), line: "Reserves Spirit while it is on" } : testView(t, gain, undefined, t.from ? "Counted without the Low Life style boxes ticked in Path of Building" : undefined, f.about)] : [];
    }).sort((x, y) => y.value! - x.value!);
    return { title: f.title, unit: f.unit, have: rows, could: [] };
  });
}

export async function numberPart(snap: Snapshot, of: string): Promise<NumberPart> {
  const b = await texts(snap.id), all = subjects(snap, b), measured = MEASURED.some(([k]) => k === of);
  const pick = all.skills.find((k) => k.key === of) ?? all.skills[0], group = measured ? snap.summary.mainGroup : pick?.group;
  const d = await ask<Without>(snap.id, { cmd: "without", group }), before = d.before;
  for (const t of arr(d.rows)) if (t.kind === "skill") t.desc ??= b.texts.find((x) => x.used && x.kind === "skill" && x.name === t.name)?.desc;
  const out: NumberPart = { skill: d.skill, damage: before.Damage, minion: before.minion, rows: [], drags: [], sometimes: [], unread: [], groups: [] };
  if (measured) {
    out.groups = measuredGroups(d, of);
    out.totals = of === "spirit" ? [{ name: "Spirit", value: before.Spirit }] : of === "life" ? [{ name: "Life", value: before.Life }] : of === "energy-shield" ? [{ name: "Energy shield", value: before.EnergyShield }] : undefined;
    if (of === "mana") {
      out.mana = { skill: d.skill, pool: before.ManaUnreserved, cost: before.ManaPerSecondCost, regen: before.ManaRegenRecovery, leech: before.ManaLeechGainRate };
      const known = new Set(out.groups.flatMap((x) => x.have.map((v) => v.name + v.line)));
      const talk = b.texts.filter((t) => t.used && !t.off).flatMap((t) => t.lines.filter((l) => /(?:Recover|Gain|Regenerate|Leech|Recoup)[^.]*\bMana\b|Mana (?:Flask|Recovery)/i.test(l) && !/Bonded:|Mana Regeneration Rate|as extra .* Mana/i.test(l) && !known.has(t.name + l)).map((l) => view({ line: l, from: t })));
      for (const t of b.texts) if (t.used && t.kind === "item" && /Mana Flask/.test(t.base ?? "") && !talk.some((v) => v.name === t.name)) talk.push(view({ line: t.lines[0] ?? "A mana flask", from: t }));
      if (talk.length) out.groups.push({ title: "Also gives mana back, not calculated", have: talk, could: [] });
      const m = await ask<{ rows: ManaRow[]; before: Fig }>(snap.id, { cmd: "mana", group });
      const cheap = new Map<string, ManaRow>();
      for (const r of arr(m.rows).sort((x, y) => y.flow - x.flow)) {
        if (r.kind === "support" && r.after.Damage < m.before.Damage * 0.5) continue; // stops being the same skill
        const k = r.kind === "support" ? r.family ?? r.name.replace(/ [IV]+$/, "") : r.kind === "affix" ? arr(r.lines).join().replace(/[\d.]+/g, "#") : String(r.id);
        if (!cheap.has(k)) cheap.set(k, r);
      }
      const dmg = (r: ManaRow) => (m.before.Damage ? (r.after.Damage / m.before.Damage - 1) * 100 : 0);
      const opt = (r: ManaRow, name: string, place: string): View => ({ kind: r.kind, name, icon: picture(r), place, line: arr(r.lines).filter((l) => /Mana|Cost/.test(l)).join(", "), lines: arr(r.lines), value: r.flow, note: Math.abs(dmg(r)) >= 0.5 ? `${dmg(r) > 0 ? "+" : ""}${dmg(r).toFixed(0)}% damage` : undefined, dist: r.dist });
      const of3 = (k: string) => [...cheap.values()].filter((r) => r.kind === k && r.flow > 0.5), points = (r: ManaRow) => r.flow / (r.dist || 1);
      out.groups.unshift(
        { title: "Support gems", unit: "a second", have: [], could: of3("support").slice(0, 5).map((r) => opt(r, r.name, r.replaces ? `In place of ${r.replaces}` : "In an open socket")) },
        { title: "Passives nearby", unit: "a second", have: [], could: of3("passive").sort((x, y) => points(y) - points(x)).slice(0, 5).map((r) => opt(r, r.name, `${r.dist} point${r.dist === 1 ? "" : "s"} away`)) },
        { title: "Item modifiers", unit: "a second", have: [], could: of3("affix").slice(0, 5).map((r) => ({ ...opt(r, arr(r.lines).join(", "), ""), line: `Best on your ${slotName(r.slot).toLowerCase()}` })) });
    }
    return out;
  }
  const skill = b.texts.filter((t) => t.used && t.group === group && t.kind === "skill");
  out.impale = skill.some((t) => t.lines.some((l) => /\bImpales? on Hit|Impale Magnitude/.test(l)));
  if (before.Damage > 0) for (const t of arr(d.rows)) {
    const base = t.from ?? before, loss = t.after ? (1 - t.after.Damage / base.Damage) * 100 : 0;
    if (loss > 0.05) out.rows.push(testView(t, loss, undefined, t.from ? "Counted without the box for it that is ticked in Path of Building" : undefined));
    else if (loss < -0.5) out.drags.push(testView(t, -loss));
    else if (t.when) { const w = (1 - t.when.after.Damage / t.when.base.Damage) * 100; if (w > 0.05) out.sometimes.push(testView(t, w, undefined, t.when.label)); }
    if (t.unread) out.unread.push(testView(t, 0));
  }
  for (const l of [out.rows, out.drags, out.sometimes]) l.sort((x, y) => y.value! - x.value!);
  return out;
}
