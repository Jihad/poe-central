// The Upgrades tools and the guide checklist: that they never leave the build in the engine changed, and never give advice that costs something they did not mention.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { test } from "node:test";
import { deflateRawSync, gunzipSync } from "node:zlib";
import { bestRunes, costOf, whenOf, gearView, loses, refundGold, runeFilter, runesView, tierOf, type GearAnswer, type Rollable } from "../lib/gear.ts";
import { checkWish, compareGuide, ids, readAdvice, readGuide, suggestStage, vocabulary, type Found } from "../lib/guide.ts";
import { beat, join, leave, LIMITS, progress, track } from "../lib/progress.ts";
import { tradeQuery, tradeView } from "../lib/trade.ts";
import type { Stats, Summary } from "../lib/types.ts";

const ROOT = path.join(import.meta.dirname, ".."), ENGINE = path.join(ROOT, "engine"), ready = existsSync(path.join(ENGINE, "pob/src"));
type Any = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
/** Like the app: a failed request is an answer too, and the engine goes on. */
const seen: Any[] = [];
function ask(xml: string, ...reqs: Any[]): Promise<Any[]> {
  return new Promise((done, fail) => {
    const p = spawn("luajit", [path.join(ENGINE, "worker.lua")], { cwd: path.join(ENGINE, "pob/src"), env: { ...process.env, ENGINE_DIR: ENGINE, LUA_PATH: "../runtime/lua/?.lua;../runtime/lua/?/init.lua;;" }, stdio: ["pipe", "pipe", "ignore"] }), out: Any[] = [];
    [{ cmd: "load", xml }, ...reqs].forEach((r, id) => p.stdin.write(`${JSON.stringify({ id, ...r })}\n`));
    createInterface({ input: p.stdout }).on("line", (l) => { let m: Any; try { m = JSON.parse(l); } catch { return; } if (m.progress) { seen.push(m); return; } out.push(m.error ? { error: m.error } : m.result); if (m.id === reqs.length) { p.kill(); done(out); } });
    p.on("error", fail);
  });
}
const demo = readFileSync(path.join(ROOT, "data/demo.xml"), "utf8");
/** The sample build with sockets in its helmet, body armour and shield. One rune is bound and one socket is empty. */
const socketed = demo.replace(/(Veiled Mask\n)([\s\S]*?)Implicits: 0\n/, "$1Sockets: S\nRune: Lesser Iron Rune\n$2Implicits: 1\n{enchant}{rune}14% increased Armour, Evasion and Energy Shield\n").replace(/(Scout&apos;s Vest\n)([\s\S]*?)Implicits: 0\n/, "$1Sockets: S S\nRune: Lesser Iron Rune\nRune: None\n$2Implicits: 1\n{enchant}{rune}14% increased Armour, Evasion and Energy Shield\n");
const RES = ["FireResist", "ColdResist", "LightningResist", "ChaosResist"];

test("gear, runes, trade and respec leave the build as it was, also after an error", { skip: !ready }, async () => {
  const p = { cmd: "passives", maxDist: 2 };
  const [, a, gear, , runes, , trade, , bad, move, b, c] = await ask(socketed, p, { cmd: "gear", goal: "both" }, p, { cmd: "runes" }, p, { cmd: "trade", slot: "Helmet", goal: "both" }, p, { cmd: "trade", slot: "Nowhere", goal: "both" }, { cmd: "respec", goal: "both", points: 5 }, p, { cmd: "runes" });
  assert.ok(gear.slots.length >= 8); assert.ok(bad.error);
  const same = (x: Any) => ({ before: x.before, options: [...x.options].sort((m: Any, n: Any) => m.id - n.id) });
  assert.deepEqual(same(b), same(a)); assert.deepEqual(c, runes);

  const v = gearView(gear as GearAnswer);
  assert.ok(v.pieces.filter((x) => x.verdict === "first").length <= 2);
  assert.ok(v.pieces.some((x) => x.lines.some((l) => l.tier)));
  for (const x of v.pieces) for (const l of x.lines) if (l.tier) assert.ok(l.tier.tier >= 1 && l.tier.best >= 1);

  assert.deepEqual(runes.slots.map((s: Any) => s.slot).sort(), ["Body Armour", "Helmet"]);
  const all = runes.slots.flatMap((s: Any) => s.options);
  assert.ok(all.length > 20);
  for (const o of all) for (const l of o.lines) assert.doesNotMatch(l, /destroys|transform|^Bonded/i);
  const rv = runesView(runes as Parameters<typeof runesView>[0]);
  assert.ok(rv.slots.every((x) => { const l = bestRunes(x.options, "both"); return l.length > 0 && new Set(l.map((o) => o.name)).size === l.length; }));
  const vest = rv.slots.find((x) => x.slot === "Body Armour")!;
  assert.ok(rv.slots.find((x) => x.slot === "Helmet")!.runes[0].ehp! > .1, "the rune in it is worth something"); assert.ok(bestRunes(vest.options, "both").filter((o) => o.replaces === "None").length > 3);

  assert.ok(trade.mods.length >= 4 && trade.min > 0 && trade.category.startsWith("armour."));

  assert.ok(move.after, "a plan is found for the sample build");
  assert.ok(move.take.length <= move.refund.length && move.refund.length <= 5);
  for (const r of RES) assert.ok(move.after[r] >= move.before[r], r);
  assert.ok(move.after.Damage >= move.before.Damage * .9999 && move.after.TotalEHP >= move.before.TotalEHP * .9999);
  const locked = new Set(Object.values(move.kept).flatMap((l) => (Array.isArray(l) ? l : [])).map((n: Any) => n.id));
  for (const n of move.refund) { assert.ok(!locked.has(n.id)); assert.notEqual(n.type, "Keystone"); }
});
test("the engine says how far it is, and never goes back", { skip: !ready }, async () => {
  seen.length = 0;
  await ask(socketed, { cmd: "gear", goal: "both" }, { cmd: "runes" }, { cmd: "respec", goal: "both", points: 3 });
  for (const id of [1, 2, 3]) {
    const l = seen.filter((m) => m.id === id).map((m) => m.progress).filter((x) => x.of);
    assert.ok(l.length >= 3, `request ${id} reports`);
    l.forEach((x, i) => assert.ok(x.done <= x.of + 1e-9 && (!i || x.done >= l[i - 1].done - 1e-9), `request ${id} moves on`));
  }
});
test("a page can tell waiting, working and stuck apart, and only for its own request", async () => {
  await track("job-aaaaaaaa", "jay", async () => {
    assert.equal(progress("job-aaaaaaaa", "jay").state, "none");
    const other = join(false), mine = join(false);
    assert.deepEqual(progress("job-aaaaaaaa", "jay"), { state: "waiting", ahead: 1 });
    leave(other); assert.equal(progress("job-aaaaaaaa", "jay").ahead, 0);
    beat(mine, { state: "running", step: "Helmet", done: 2, of: 8 });
    const now = mine.beat, p = progress("job-aaaaaaaa", "jay", now + 1000);
    assert.deepEqual([p.state, p.step, p.done, p.of, p.stuck], ["running", "Helmet", 2, 8, false]);
    assert.equal(progress("job-aaaaaaaa", "jay", now + LIMITS.tell + 1).stuck, true);
    assert.equal(progress("job-aaaaaaaa", "friend").state, "none");
    leave(mine); assert.equal(progress("job-aaaaaaaa", "jay").state, "none");
  });
  assert.equal(progress("job-aaaaaaaa", "jay").state, "none");
});
test("a build without damage gets a reason instead of advice", { skip: !ready }, async () => {
  const bare = demo.replace(/<Skill [\s\S]*?<\/Skill>/g, ""), [, gear, trade, both] = await ask(bare, { cmd: "gear", goal: "damage" }, { cmd: "trade", slot: "Helmet", goal: "damage" }, { cmd: "gear", goal: "both" });
  assert.match(gear.error, /no damage/); assert.match(trade.error, /no damage/);
  const w = gearView(both as GearAnswer).pieces.find((p) => p.slot === "Weapon 1")!;
  assert.deepEqual([w.verdict, w.why], ["judge", "damage"]);
});
test("one goal may cost the other at most 2%", { skip: !ready }, async () => {
  const [, d, e] = await ask(demo, { cmd: "respec", goal: "damage", points: 10 }, { cmd: "respec", goal: "defence", points: 10 });
  if (d.after) assert.ok(d.after.Damage > d.before.Damage && d.after.TotalEHP >= d.before.TotalEHP * .9799);
  if (e.after) assert.ok(e.after.TotalEHP > e.before.TotalEHP && e.after.Damage >= e.before.Damage * .9799);
});

const roll = (id: string, level: number, line: string, wear = true, type: "Prefix" | "Suffix" = "Prefix"): Rollable => ({ id, type, level, lines: [line], wear });
test("tiers are only named when one modifier can explain the line", () => {
  const mods = [roll("a1", 80, "+(100-119) to maximum Life", false), roll("a2", 60, "+(80-99) to maximum Life"), roll("a3", 40, "+(60-79) to maximum Life"), roll("r", 1, "+(6-10)% to Fire Resistance", true, "Suffix")];
  assert.deepEqual(tierOf("+71 to maximum Life", mods), { tier: 3, best: 2, range: "+(60-79) to maximum Life" });
  assert.equal(tierOf("+500 to maximum Life", mods), undefined);
  assert.equal(tierOf("+71 to maximum Mana", mods), undefined);
  assert.equal(tierOf("+71 to maximum Life", [...mods, { ...roll("h", 50, ""), lines: ["(10-20)% increased Evasion Rating", "+(50-90) to maximum Life"] }]), undefined);
});
const stats = (o: Record<string, number> = {}) => ({ Damage: 100, TotalEHP: 1000, FireResist: 75, EffectiveMovementSpeedMod: 1.3, ...o }) as Stats;
test("a verdict says what would be lost, and not everything is urgent", () => {
  const slot = (name: string, value: number, o = {}) => ({ slot: name, rarity: "RARE", type: "Ring", without: stats(), lines: [], mods: [], target: { mods: ["x"], value, after: stats({ Damage: 100 + value }) }, ...o });
  const v = gearView({ before: stats(), level: 90, skill: "x", assumes: [], slots: [slot("A", 40), slot("B", 38), slot("C", 36), slot("D", 1), slot("E", -30), slot("F", 90, { rarity: "UNIQUE" }), slot("G", 80, { lines: [{ text: "odd", unread: true }] })] });
  assert.deepEqual(v.pieces.map((p) => [p.slot, p.verdict]), [["A", "first"], ["B", "improve"], ["C", "improve"], ["D", "keep"], ["E", "keep"], ["F", "judge"], ["G", "judge"]]);
  assert.deepEqual(loses(stats(), stats({ FireResist: 45, EffectiveMovementSpeedMod: 1 })), ["30% movement speed", "30% fire resistance"]);
});
test("refund gold follows the known levels", () => { assert.equal(refundGold(90, 1), 5100); assert.equal(refundGold(100, 10), 101000); assert.equal(refundGold(5, 1), 100); });
test("the trade link holds the search, for a level that can wear it", () => {
  const v = tradeView({ category: "armour.helmet", min: 12.5, level: 72, mods: [{ id: "explicit.stat_1", text: "# to maximum Life", weight: 1.234, gain: 5 }, { id: "explicit.stat_2", text: "#% to Fire Resistance", weight: 2, gain: 9 }] }, "Some League");
  const u = new URL(v.url), q = JSON.parse(gunzipSync(Buffer.from(u.pathname.split("/").pop()!, "base64url")).toString());
  assert.equal(u.host, "pathofexile2.com"); assert.ok(u.pathname.includes("/Some%20League/"));
  assert.equal(q.filters.req_filters.filters.lvl.max, 72); assert.equal(q.stats[0].filters[0].id, "explicit.stat_2"); assert.equal(q.status.option, "securable");
  assert.equal(tradeQuery({ category: "x", min: 1, level: 1, mods: Array.from({ length: 60 }, (_, i) => ({ id: `e${i}`, weight: 1 })) }).stats[0].filters.length, 25);
});

const guide = { name: "Endgame - Test guide", author: "me", link: "javascript:alert(1)", ascendancy: "x", passives: ["a1", { id: "b2", level_interval: [1, 30] }, "gone"],
  skills: [{ id: "Metadata/Items/Gem/SkillGemOne", support_skills: [{ id: "Metadata/Items/Gems/SupportGemTwo" }] }, { id: "Metadata/Items/Gem/SkillGemLate", level_interval: [80, 100] }],
  inventory_slots: [{ inventory_id: "Ring1", additional_text: "Pearl Ring\n1. +40% to Fire Resistance\n2. +10 to maximum Life" }, { inventory_id: "Ring2", unique_name: "Good Ring" }, { inventory_id: "Boots1", additional_text: "<red>{Movement speed} matters most\n10% increased Movement Speed" }, { inventory_id: "Toes1", unique_name: "x" }] };
const zip = (files: [string, Buffer][]) => {
  const parts: Buffer[] = [], heads: Buffer[] = []; let at = 0;
  for (const [name, data] of files) { const z = deflateRawSync(data), n = Buffer.from(name), l = Buffer.alloc(30), c = Buffer.alloc(46); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt32LE(z.length, 18); l.writeUInt32LE(data.length, 22); l.writeUInt16LE(n.length, 26); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(z.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42); parts.push(l, n, z); heads.push(c, n); at += 30 + n.length + z.length; }
  const dir = Buffer.concat(heads), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(dir.length, 12); e.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, dir, e]);
};
const file = (o: object = guide) => Buffer.from(JSON.stringify(o));
test("guide files: one, several in a zip, and broken ones", () => {
  const g = readGuide("x.build", file());
  assert.equal(g.stages.length, 1); assert.equal(g.stages[0].link, ""); assert.equal(g.stages[0].slots.length, 3);
  assert.deepEqual(readGuide("Title.zip", zip([["a/Early.build", file({ ...guide, name: "Early lvl 20-60 - T" })], ["../../b.build", file()], ["readme.txt", Buffer.from("hi")]])).stages.map((s) => s.name), ["Early lvl 20-60 - T", "Endgame - Test guide"]);
  for (const [n, b] of [["x.build", Buffer.from("nope")], ["x.build", Buffer.from("{}")], ["x.zip", zip([["a.txt", Buffer.from("x")]])], ["x.zip", zip([["bomb.build", Buffer.alloc(50_000_000)]])], ["x.zip", zip([["a.build", file()]]).subarray(0, 60)], ["x.zip", zip(Array.from({ length: 12 }, (_, i) => [`${i}.build`, Buffer.alloc(1_900_000, 32)]))]] as [string, Buffer][]) assert.throws(() => readGuide(n, b), Error);
});
test("odd names in a guide file are just unknown", () => {
  const s = readGuide("x.build", file({ passives: ["constructor", "toString"], skills: [{ id: "constructor", support_skills: [{ id: "toString" }] }], inventory_slots: [{ inventory_id: "constructor", unique_name: "x" }, { inventory_id: "Flask1", slot_x: .5, additional_text: "1. constructor\n2. 5 toString" }] })).stages[0];
  assert.deepEqual(s.slots.map((x) => x.slot), ["Flask 1"]);
  const v = compareGuide(s, { level: 1, items: [], skills: [], ascendancy: "" } as unknown as Summary, { passives: {}, gems: {}, vocabulary: [] });
  assert.equal(v.unknownPassives, 2); assert.equal(v.skills[0].state, "unknown"); assert.equal(v.counts.of, 0);
});
test("rune wording: what is always on, what depends, what costs", () => {
  for (const l of ["+2 to Armour per 1 Spirit", "+5% Chance to Block", "Regenerate 2% of maximum Life per second", "+3% to Critical Hit Chance", "Hits against you have 50% reduced Critical Damage Bonus"]) assert.equal(whenOf(l), false, l);
  for (const l of ["50% increased Attack Damage against Rare or Unique Enemies", "25% chance for Spell Skills to fire 2 additional Projectiles", "Recover 5% of maximum Life on Kill", "Enemies you Curse take 6% increased Damage"]) assert.equal(whenOf(l), true, l);
  for (const l of ["-10% to all Maximum Elemental Resistances", "All damage taken bypasses Runic Ward", "15% less maximum Life", "Unwavering Stance", "+200 Intelligence Requirement"]) assert.equal(costOf(l), true, l);
  for (const l of ["50% reduced effect of Curses on you", "Cannot be Frozen", "-10 Physical Damage taken from Attack Hits", "30% reduced Slowing Potency of Debuffs on You"]) assert.equal(costOf(l), false, l);
});
test("a gain that costs a lot of the other number does not win", () => {
  const st = (Damage: number, TotalEHP: number) => ({ Damage, TotalEHP }) as unknown as Stats, slot = (name: string, after: Stats, value: number) => ({ slot: name, rarity: "RARE", type: "", without: st(1, 1), lines: [], mods: [], target: { mods: [], after, value } });
  const v = gearView({ before: st(100, 100), level: 90, skill: "", assumes: [], slots: [slot("Gloves", st(117, 72), 12), slot("Ring 1", st(112, 99), 11)] });
  assert.equal(v.pieces.find((p) => p.slot === "Gloves")!.verdict, "improve"); assert.equal(v.pieces.find((p) => p.slot === "Ring 1")!.verdict, "first");
});
test("guide wishes read hybrids and compare numbers", () => {
  const v = vocabulary(["+#% to Fire Resistance", "+#% to Cold Resistance", "+#% to all Elemental Resistances", "+# to Dexterity", "+# to maximum Life", "#% increased Movement Speed", "+# to maximum Energy Shield", "#% increased Energy Shield", "#% increased Critical Hit Chance", "#% increased Mana Regeneration Rate", "#% increased Rarity of Items found", "#% increased Evasion Rating"].map((l) => l.replace(/#/g, "10")));
  const is = (wish: string, mod: string, want: string) => assert.equal(checkWish(wish, [mod], v), want, `${wish} / ${mod}`);
  is("35% Movement Speed", "15% increased Movement Speed", "lower"); is("+150 Life", "+20 to maximum Life", "lower"); is("30-35% Movement Speed", "30% increased Movement Speed", "have");
  is("Fire Resistance", "+12% to all Elemental Resistances", "have"); is("Fire Res", "+20% to Fire and Chaos Resistances", "have"); is("Dexterity", "+10 to all Attributes", "have"); is("Evasion", "50% increased Evasion and Energy Shield", "have"); is("All Res", "+12% to all Elemental Resistances", "have");
  is("Crit Chance", "30% increased Critical Hit Chance", "have"); is("Mana Regen", "+5 to Dexterity", "missing"); is("Rarity", "15% increased Rarity of Items found", "have");
  is("40% Energy Shield", "+30 to maximum Energy Shield", "missing"); is("Increased Energy Shield", "+30 to maximum Energy Shield", "unknown");
});
test("runes that nobody can find are left out, but a missing price alone is no reason", () => {
  const items = (JSON.parse(readFileSync(path.join(ROOT, "data/library.json"), "utf8")) as { items: { name: string; enabled: boolean }[] }).items, real = runeFilter(items, ["Newly Found Rune"]);
  for (const n of ["Lesser Tempered Rune", "Tempered Rune", "Greater Tempered Rune", "Greater Vision Rune"]) assert.equal(real(n), false, n);
  for (const n of ["Greater Iron Rune", "Fenumus' Rune of Agony", "Legacy of Bramblejack", "Legacy of Mjolner", "Newly Found Rune"]) assert.equal(real(n), true, n);
});
test("the rune list follows the goal", () => {
  const row = (replaces: string, dmg: number, ehp: number) => ({ name: "R", replaces, lines: [], dmg, ehp, loses: [] });
  assert.equal(bestRunes([row("A", 2, 0), row("B", 8, -7)], "damage")[0].replaces, "B");
  assert.equal(bestRunes([row("A", 2, 0), row("B", 8, -7)], "both")[0].replaces, "A");
  assert.equal(bestRunes([row("A", 2, 0), row("None", 2, 0)], "both")[0].replaces, "None");
});
test("the stage follows the character's level", () => {
  const g = readGuide("t.zip", zip([["1", 0], ["lvl 1-40", 0], ["Early maps", 0], ["Endgame", 0]].map(([n]) => [`${n}.build`, file({ ...guide, name: String(n) })])));
  assert.deepEqual([20, 70, 95].map((l) => g.stages[suggestStage(g, l)].name), ["lvl 1-40", "Early maps", "Endgame"]);
});
test("wishes are matched by kind, and only when the game knows them", () => {
  const v = vocabulary(["#% to Fire Resistance", "# to maximum Energy Shield", "#% increased maximum Energy Shield", "#% increased Energy Shield Recharge Rate", "#% increased Movement Speed", "#% increased Critical Hit Chance for Spells", "#% increased Critical Hit Chance"]);
  assert.equal(checkWish("+40% to Fire Resistance", ["+41% to Fire Resistance"], v), "have");
  assert.equal(checkWish("+40% to Fire Resistance", ["+12% to Fire Resistance"], v), "lower");
  assert.equal(checkWish("80% increased maximum Energy Shield", ["30% increased Energy Shield Recharge Rate"], v), "missing");
  assert.equal(checkWish("10% increased Critical Hit Chance for Spells", ["20% increased Critical Hit Chance"], v), "missing");
  assert.equal(checkWish("Movement Speed", ["30% increased Movement Speed"], v), "have");
  assert.equal(checkWish("whatever looks nice", ["30% increased Movement Speed"], v), "unknown");
  assert.deepEqual(readAdvice("Pearl Ring\n1. +149 to maximum Mana\nAny ring is fine early"), { base: "Pearl Ring", wants: ["+149 to maximum Mana"], notes: ["Any ring is fine early"], example: false });
});
test("a guide is compared with the build at its level", () => {
  const s = readGuide("x.build", file()).stages[0], mod = (text: string) => ({ text });
  const b = { level: 60, ascendancy: "x", items: [{ slot: "Ring 1", name: "Good Ring", rarity: "UNIQUE", mods: [] }, { slot: "Ring 2", name: "Old Band", rarity: "RARE", mods: [mod("+45% to Fire Resistance"), mod("+5 to maximum Life")] }, { slot: "Boots", name: "Shoes", rarity: "RARE", mods: [] }], skills: [{ enabled: true, gems: [{ name: "One", enabled: true, support: false }, { name: "Two I", enabled: true, support: true }] }] } as unknown as Summary;
  const node = (id: number, have: boolean) => ({ id, name: `n${id}`, type: "Notable", stats: [], have });
  const f: Found = { passives: { a1: node(1, true), b2: node(2, false) }, gems: { "Metadata/Items/Gem/SkillGemOne": { name: "One", support: false }, "Metadata/Items/Gems/SupportGemTwo": { name: "Two II", support: true } }, vocabulary: ["#% to Fire Resistance", "# to maximum Life", "#% increased Movement Speed"] };
  const v = compareGuide(s, b, f);
  assert.deepEqual(v.slots.map((x) => [x.slot, x.unique?.state ?? x.wants.map((w) => w.state).join()]), [["Ring 2", "have,lower"], ["Ring 1", "have"], ["Boots", "missing"]]);
  assert.equal(v.skills.length, 1); assert.equal(v.later, 1); assert.equal(v.skills[0].supports[0].state, "lower"); assert.equal(v.unknownPassives, 1);
  assert.deepEqual(v.passives.map((p) => p.name), ["n1"], "a passive for lower levels is not asked for any more");
  assert.deepEqual(ids(s).gems.length, 3);
});
