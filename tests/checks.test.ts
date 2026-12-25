import assert from "node:assert/strict";
import { test } from "node:test";
import { check, weakestHit } from "../lib/checks.ts";
import { classify, clean } from "../lib/classify.ts";
import type { Summary } from "../lib/types.ts";

const base = (stats: Record<string, number>, over: Partial<Summary> = {}): Summary => ({
  level: 70, class: "Shadow", ascendancy: "Infiltrator", treeVersion: "1_0", skills: [], items: [], notables: [], keystones: [], mainGroup: 1, points: { used: 80, ascendancy: 4 }, enemy: "Pinnacle", resistancePenalty: -60,
  stats: { Damage: 1, FireResist: 75, ColdResist: 75, LightningResist: 75, FireResistMax: 75, ColdResistMax: 75, LightningResistMax: 75, ChaosResist: 60, ...stats }, ...over,
});
test("a capped build has nothing to fix", () => assert.deepEqual(check(base({})), []));
test("missing resistance is reported with the real damage factor", () => {
  const [c] = check(base({ LightningResist: 25 }));
  assert.equal(c.level, "bad"); assert.match(c.why, /3\.0 times/); assert.equal(c.mod, "+50% to Lightning Resistance");
});
test("a raised cap is respected", () => assert.match(check(base({ FireResistMax: 80 }))[0].title, /75%, cap is 80%/));
test("unmet attributes and unspent points", () => {
  const t = check(base({ ReqDex: 100, Dex: 90 }, { points: { used: 60, ascendancy: 0 } })).map((c) => c.title);
  assert.deepEqual(t, ["Dexterity is 10 short", "At least 9 passive points not spent"]);
});
test("weakest hit", () => assert.equal(weakestHit(base({ PhysicalMaximumHitTaken: 900, FireMaximumHitTaken: 2000 }).stats)?.type, "Physical"));
test("wiki markup becomes plain text", () => assert.equal(clean("[[Desecrate]]s a [[Rare|rare]] item&lt;br&gt;Esh&amp;#039;s"), "Desecrates a rare item\nEsh's"));
test("classification", () => {
  const raw = { cls: "StackableCurrency", help: "", level: 1, enabled: true, tags: [], added: "", page: "" };
  const chaos = classify({ ...raw, name: "Chaos Orb", description: "Removes a random modifier and augments a Rare item with a new random modifier", source: "" });
  assert.deepEqual([chaos.family, chaos.origin, chaos.action], ["Core currency", "General drops", "Swap a modifier"]);
  assert.equal(classify({ ...raw, name: "Lesser Essence of X", description: "", source: "Drop from monsters frozen in essences." }).origin, "Essences");
});
