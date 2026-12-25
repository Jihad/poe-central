import type { Glyph } from "../components/glyph";
import type { Stats, Summary } from "./types";

export type Check = { level: "bad" | "warn" | "note"; title: string; why: string; fix: string; term?: string; mod?: string; glyph: Glyph };
export const ELEMENTS = ["Fire", "Cold", "Lightning"] as const;
export const HITS = ["Physical", "Fire", "Cold", "Lightning", "Chaos"] as const;

export const weakestHit = (s: Stats) =>
  HITS.map((h) => ({ type: h, value: s[`${h}MaximumHitTaken`] ?? 0 })).filter((h) => h.value > 0).sort((a, b) => a.value - b.value)[0];

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

/** Below the cap, resistance is worth more than anything else against that damage. */
function weakFix(h: string, s: Stats): string {
  if (h === "Physical") return "More armour, life or energy shield, or physical damage taken as another type.";
  const gap = (s[`${h}ResistMax`] ?? 75) - (s[`${h}Resist`] ?? 0);
  return gap > 0 ? `${h} resistance first: you are ${gap}% below the cap.` : "You are at the cap, so more life or energy shield.";
}
/** Every rule here uses a hard game limit or a number the engine calculated, never a guess about what is "enough". */
export function check(b: Summary): Check[] {
  const s = b.stats, out: Check[] = [];
  const low = ELEMENTS.map((e) => ({ e, now: s[`${e}Resist`] ?? 0, cap: s[`${e}ResistMax`] ?? 75 })).filter((r) => r.now < r.cap).sort((x, y) => x.now - y.now);
  for (const r of low) {
    const gap = r.cap - r.now;
    // At 75% you take 25 per 100, so 48% (52 per 100) means about twice the damage.
    const times = (100 - r.now) / (100 - r.cap);
    out.push({ level: gap >= 15 ? "bad" : "warn", glyph: r.e.toLowerCase() as Glyph, title: `${r.e} resistance is ${r.now}%, cap is ${r.cap}%`, term: "Resistances",
      why: `${r.e} hits deal ${times.toFixed(1)} times what they would at the cap.`, fix: `Find +${gap}% ${r.e.toLowerCase()} resistance on gear or runes.`, mod: `+${gap}% to ${r.e} Resistance` });
  }
  const chaos = s.ChaosResist ?? 0;
  if (chaos < 0) out.push({ level: "warn", glyph: "chaos", title: `Chaos resistance is ${chaos}%`, why: "Below zero, chaos and poison damage is increased instead of reduced.", fix: "An Amethyst Ring or one chaos resistance modifier usually clears this.", mod: `+${-chaos}% to Chaos Resistance` });
  else if (chaos < 30) out.push({ level: "note", glyph: "chaos", title: `Chaos resistance is ${chaos}%`, why: "It is above zero, but still far from its cap.", fix: "Take it when it comes along with other stats you need.", mod: "+20% to Chaos Resistance" });

  for (const [a, name] of [["Str", "Strength"], ["Dex", "Dexterity"], ["Int", "Intelligence"]] as const) {
    const need = s[`Req${a}`] ?? 0, have = s[a] ?? 0;
    if (need > have) out.push({ level: "bad", glyph: a.toLowerCase() as Glyph, title: `${name} is ${need - have} short`, why: `Something you use needs ${need} and you have ${have}. In game it would switch off.`, fix: `Switch a small attribute passive to ${name}, or add it on a ring or amulet.`, mod: `+${need - have} to ${name}` });
  }
  const spend = s.ManaPerSecondCost ?? 0, regen = s.ManaRegenRecovery ?? 0, mana = s.ManaUnreserved ?? 0;
  if (spend > regen && mana > 0) {
    const secs = mana / (spend - regen);
    if (secs < 20) out.push({ level: secs < 6 ? "warn" : "note", glyph: "mana", title: `Your main skill empties your mana in ${secs.toFixed(0)} seconds, before leech and flasks`, why: `Nonstop use costs ${fmt(spend)} mana a second and you regenerate ${fmt(regen)}. If leech or a flask already keeps you going, ignore this.`, fix: "Add mana regeneration, mana leech or cost efficiency.", mod: "30% increased Mana Regeneration Rate" });
  }
  const main = b.skills.find((k) => k.index === b.mainGroup);
  const supports = main?.gems.filter((g) => g.support && g.enabled).length ?? 0;
  if (main && main.gems.length && supports < 5) out.push({ level: supports < 3 ? "warn" : "note", glyph: "gem", title: `${main.name} has ${supports} support${supports === 1 ? "" : "s"}`, why: "A skill gem can hold up to five once its sockets are opened with Jeweller's Orbs.", fix: "See which support adds the most under Upgrades." });
  const spent = b.points.used, atLeast = b.level - 1;
  if (spent > 0 && spent < atLeast) out.push({ level: "warn", glyph: "passive", title: `At least ${atLeast - spent} passive point${atLeast - spent === 1 ? "" : "s"} not spent`, why: `Level ${b.level} gives ${atLeast} points before any quest rewards, and this build uses ${spent}.`, fix: "See the best next passives under Upgrades." });
  if ((s.SpiritUnreserved ?? 0) >= 30) out.push({ level: "note", glyph: "spirit", title: `${fmt(s.SpiritUnreserved)} Spirit is not used`, why: "Persistent buffs and minions reserve Spirit. Unused Spirit does nothing.", fix: "Look for a persistent buff that fits in it.", term: "Spirit" });
  const empty = b.items.filter((i) => !i.name && !/Flask|Set|Weapon 2/.test(i.slot)).map((i) => i.slot);
  if (empty.length) out.push({ level: "warn", glyph: "gear", title: `Empty: ${empty.join(", ")}`, why: "An empty slot is the cheapest upgrade there is.", fix: "Fill it with anything that has life or a missing resistance." });

  const hits = HITS.map((h) => ({ h, v: s[`${h}MaximumHitTaken`] ?? 0 })).filter((x) => x.v > 0).sort((a, z) => a.v - z.v);
  if (hits.length > 1 && hits[hits.length - 1].v / hits[0].v > 1.8) out.push({ level: "note", glyph: hits[0].h.toLowerCase() as Glyph, title: `${hits[0].h} damage is your weak side`, why: `A single ${hits[0].h.toLowerCase()} hit above ${fmt(hits[0].v)} kills you, while you survive ${fmt(hits[hits.length - 1].v)} of ${hits[hits.length - 1].h.toLowerCase()}.`, fix: weakFix(hits[0].h, s) });

  const rank = { bad: 0, warn: 1, note: 2 };
  return out.sort((a, z) => rank[a.level] - rank[z.level]);
}

/** Things the engine could not read, so its numbers leave them out. */
export function blindSpots(b: Summary): string[] {
  const out = b.items.flatMap((i) => (i.mods ?? []).filter((m) => m.unread).map((m) => `${i.name}: ${m.text}`));
  for (const k of b.skills) for (const g of k.gems) if (g.unknown) out.push(`${k.name || "Skill"}: ${g.name} is not in the engine's gem data`);
  return out;
}
