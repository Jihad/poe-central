// "How it works" on six builds of different classes, made in the engine. Run after every engine or data update:
// a changed wording in the game shows up here as a missing row, and a pattern that got too greedy as a forbidden one.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { test } from "node:test";
import { loop, resource, resources, role, steps, wearables, type Role, type Texts } from "../lib/how.ts";

const ROOT = path.join(import.meta.dirname, ".."), ENGINE = path.join(ROOT, "engine"), ready = existsSync(path.join(ENGINE, "pob/src")) && existsSync(path.join(ROOT, "data/ref.json"));
const ref = ready ? JSON.parse(readFileSync(path.join(ROOT, "data/ref.json"), "utf8")) : { keywords: [], uniques: [], bases: [] };
type Any = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
function ask(build: string, ...reqs: Any[]): Promise<Any[]> {
  return new Promise((done, fail) => {
    const p = spawn("luajit", [path.join(ENGINE, "worker.lua")], { cwd: path.join(ENGINE, "pob/src"), env: { ...process.env, ENGINE_DIR: ENGINE, LUA_PATH: "../runtime/lua/?.lua;../runtime/lua/?/init.lua;;" }, stdio: ["pipe", "pipe", "ignore"] }), out: Any[] = [];
    [{ cmd: "load", xml: readFileSync(path.join(ROOT, `tests/builds/${build}.xml`), "utf8") }, ...reqs].forEach((r, id) => p.stdin.write(`${JSON.stringify({ id, ...r })}\n`));
    createInterface({ input: p.stdout }).on("line", (l) => { let m: Any; try { m = JSON.parse(l); } catch { return; } if (m.progress) return; if (m.error) { p.kill(); return fail(new Error(m.error)); } if (m.id > 0) out.push(m.result); if (m.id === reqs.length) { p.kill(); done(out); } });
    p.on("error", fail);
  });
}
const texts = async (build: string): Promise<Texts> => { const [b] = await ask(build, { cmd: "texts" }); return { ...b, texts: [...b.texts, ...wearables(ref)] } as Texts; };
const names = (b: Texts, id: string, k: Role, side: "have" | "could") => (loop(b, resource(id)!, ref.keywords).groups.find((g) => g.role === k)?.[side] ?? []).map((x) => x.from.name ?? x.line);
const skill = (b: Texts, name: string) => b.texts.find((t) => t.used && t.kind === "skill" && t.name === name)!;
const chain = (b: Texts, name: string) => steps(b, skill(b, name), ref.keywords).map((s) => [s.title, s.who.map((t) => t.part ?? t.name)] as const);

test("sentences that must never count as a gain", () => {
  const is = (id: string, line: string) => role(resource(id)!, line);
  assert.equal(is("combo", "Cannot Support Skills which already gain Combo."), undefined);
  assert.notEqual(is("power", "Gain Endurance Charges instead of Power Charges"), "gain");
  assert.equal(is("darkness", "80% less Darkness gained while active"), "against");
  assert.equal(is("darkness", "Inflicts the Engulfed in Darkness Debuff."), undefined);
  assert.equal(is("rage", "Grants 59% increased Rage effect"), "mention");
  assert.notEqual(is("darkness", "Supported Skills grant Rage equal to 100% of Darkness Consumed"), "gain");
  assert.equal(is("rage", "Cannot gain Rage while using this Skill"), "against");
  assert.equal(is("power", "The Power of the monster counts"), undefined);
});
test("Shadow: Eclipse is explained from Blade of Night to Glory", { skip: !ready }, async () => {
  const b = await texts("shadow");
  assert.deepEqual(resources(b).map((r) => r.id), ["glory", "darkness"]);
  const c = chain(b, "Eclipse");
  assert.deepEqual(c.map((x) => x[0]), ["Engulf enemies in Darkness", "Impale", "Gain Darkness", "Fill Glory", "Use Eclipse"]);
  assert.deepEqual(c[0][1], ["Blade of Night"]); assert.deepEqual(c[1][1], ["Whirling Blades"]); assert.ok(c[2][1].includes("Conceal"));
  assert.deepEqual(names(b, "glory", "gain", "have"), ["Glorious Carnage"]);
  assert.ok(names(b, "glory", "gain", "could").includes("Meginord's Girdle"));
  assert.ok(names(b, "darkness", "gain", "could").includes("Grim Bargain"));
  for (const k of ["gain", "rate", "cap", "keep"] as Role[]) for (const x of [...names(b, "glory", k, "could"), ...names(b, "darkness", k, "could")]) assert.ok(!/Banner|Inner Rage|Dark Torture|Mutated/.test(x), x);
});
test("Druid: Walking Calamity fills Glory from Rage, and more maximum Rage carries a warning", { skip: !ready }, async () => {
  const b = await texts("druid"), c = chain(b, "Walking Calamity"), have = names(b, "rage", "gain", "have");
  assert.equal(c[0][0], "Gain Rage"); assert.ok(c[0][1].includes("Eternal Rage")); assert.ok(!c[0][1].includes("Walking Calamity"));
  assert.ok(have.includes("Rage I") && have.includes("Ferocious Roar"));
  assert.ok(!names(b, "rage", "gain", "could").includes("Inner Rage"));
  assert.ok(loop(b, resource("glory")!, ref.keywords).caution);
  assert.ok(!names(b, "rage", "keep", "could").includes("Lunar Blessing"));
});
test("Monk: Combo comes from other Strikes, Falling Thunder spends Power Charges", { skip: !ready }, async () => {
  const b = await texts("monk"), who = chain(b, "Tempest Bell")[0][1];
  assert.ok(who.includes("Killing Palm") && who.includes("Siphoning Strike") && !who.includes("Tempest Bell"));
  assert.ok(names(b, "power", "spend", "have").includes("Falling Thunder")); assert.ok(names(b, "power", "gain", "have").includes("Killing Palm"));
  for (const x of names(b, "power", "gain", "could")) assert.ok(!/Wing Blast|Devour|Charged Sparks|Resonance/.test(x), x);
});
test("Warrior, Witch and a level 20 Ranger", { skip: !ready }, async () => {
  const w = await texts("warrior"), c = chain(w, "Hammer of the Gods");
  assert.equal(c[0][0], "Heavy Stun"); assert.ok(c[0][1].includes("Boneshatter"));
  const witch = await texts("witch"); assert.ok(names(witch, "power", "spend", "have").includes("Raise Zombie")); assert.ok(!names(witch, "power", "gain", "could").includes("Killing Palm"));
  assert.deepEqual(resources(await texts("low")), []);
});
test("taking things away never changes the skill or the build, and minions are measured by the minion", { skip: !ready }, async () => {
  const [a, , again] = await ask("shadow", { cmd: "without" }, { cmd: "without", group: 3 }, { cmd: "without" });
  assert.equal(a.before.Damage, again.before.Damage); assert.equal(a.rows.length, again.rows.length); assert.equal(a.skill, again.skill);
  assert.ok(!a.rows.some((r: Any) => r.kind === "skill" && r.name === a.skill));
  const [m] = await ask("witch", { cmd: "without" }); assert.equal(m.before.minion, true); assert.ok(m.before.Damage > 0);
});
