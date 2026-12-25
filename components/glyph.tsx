// Small line drawings for stats, so a number can be recognised before it is read. They always sit next to a word.
const P = {
  damage: "M20 4l-1 5-9 9-4-4 9-9zM5 13l6 6M8 16l-4 4", ehp: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z", life: "M12 20C5 15 3 12 3 8.500a4.500 4.500 0 0 1 9-1.500 4.500 4.500 0 0 1 9 1.500C21 12 19 15 12 20z",
  es: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8", armour: "M8 4l4 2 4-2 5 4-3 4v8H6v-8L3 8z", evasion: "M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7",
  fire: "M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2 3 4 1-2 1-5 1-8z", cold: "M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9.500 4.500L12 7l2.500-2.500M9.500 19.500L12 17l2.500 2.500", lightning: "M13 2L5 13h6l-1 9 8-12h-6z",
  chaos: "M12 3a8 8 0 0 0-5 14v3h10v-3a8 8 0 0 0-5-14zM9 11v1.500M15 11v1.500M11 20v-2M13 20v-2", physical: "M6 4c2 5 2 11 0 16M12 3c2 6 2 12 0 18M18 4c2 5 2 11 0 16", mana: "M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z",
  spirit: "M12 3l2.500 6.500L21 12l-6.500 2.500L12 21l-2.500-6.500L3 12l6.500-2.500z", speed: "M5 5l7 7-7 7M12 5l7 7-7 7", crit: "M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14M12 2v6M12 16v6M2 12h6M16 12h6",
  gem: "M7 4h10l4 6-9 11L3 10zM3 10h18M9 10l3 11 3-11", passive: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 3v5M12 16v5M3 12h5M16 12h5", gear: "M7 9a5 5 0 0 1 10 0v3H7zM5 12h14v8H5z",
  str: "M9 8.500C9 7 15 7 15 9M9 15c0 2 6 2 6 0s-6-2-6-5", dex: "M9 7h2c5 0 5 10 0 10H9z", int: "M12 7v10M9.500 7h5M9.500 17h5",
} as const;
export type Glyph = keyof typeof P;
const RING = new Set<Glyph>(["str", "dex", "int"]);
const COLOR: Partial<Record<Glyph, string>> = { fire: "fire", cold: "cold", lightning: "lightning", chaos: "chaos", physical: "physical", life: "life", es: "es", mana: "mana", evasion: "dex", armour: "str", spirit: "spirit", str: "str", dex: "dex", int: "int" };
export function Glyph({ g, size = 18 }: { g: Glyph; size?: number }) {
  return <svg className="glyph" width={size} height={size} viewBox="0 0 24 24" aria-hidden style={{ color: COLOR[g] ? `var(--${COLOR[g]})` : "var(--soft)" }}>
    <path d={P[g] + (RING.has(g) ? "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20" : "")} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
/** The drawing that fits a modifier line, by what it raises. */
export function glyphFor(line: string): Glyph {
  const t = line.toLowerCase();
  const hit = ([[/energy shield/, "es"], [/evasion/, "evasion"], [/armour/, "armour"], [/maximum life|life/, "life"], [/critical/, "crit"], [/speed/, "speed"], [/fire/, "fire"], [/cold/, "cold"], [/lightning/, "lightning"], [/chaos|poison/, "chaos"], [/physical/, "physical"], [/mana/, "mana"], [/strength/, "str"], [/dexterity/, "dex"], [/intelligence/, "int"], [/level of/, "gem"]] as [RegExp, Glyph][]).find(([re]) => re.test(t));
  return hit?.[1] ?? "damage";
}
