// "How it works": reads the game's own sentences and sorts what gives, keeps or blocks a resource.
// Nothing here is written for one class or one skill. Every row keeps the sentence it came from, and a sentence that
// fits no pattern is listed as a mention instead of being given a meaning.

export type Text = {
  kind: "skill" | "support" | "passive" | "item" | "affix" | "rune" | "unique" | "base"; name: string; part?: string; used?: boolean; off?: boolean; group?: number; on?: string;
  desc?: string; lines: string[]; tags?: string; weapon?: string; fits?: number[]; lineage?: boolean; tier?: number;
  id?: number; type?: string; icon?: string; dist?: number; asc?: string; slot?: string; slots?: string[]; base?: string; rarity?: string; level?: number;
};
export type Texts = { texts: Text[]; level: number; ascendancy: string; weapons: string[] };
export type Rule = { name: string; description: string };
export type Role = "gain" | "rate" | "cap" | "keep" | "against" | "spend" | "payoff" | "need" | "mention";
export type Row = { role: Role; line: string; from: Text; also?: number };
export type Resource = { id: string; name: string; noun: string; own?: boolean; rule: string };

/** Resources with a reviewed set of patterns. `own` means every skill keeps its own count, as the game does for Glory and Combo. */
export const RESOURCES: Resource[] = [
  { id: "glory", name: "Glory", noun: "Glory", own: true, rule: "Glory" },
  { id: "darkness", name: "Darkness", noun: "Darkness", rule: "Darkness" },
  { id: "rage", name: "Rage", noun: "Rage", rule: "Rage" },
  { id: "combo", name: "Combo", noun: "Combo", own: true, rule: "Combo" },
  { id: "power", name: "Power Charges", noun: "Power Charges?", rule: "Charges" },
  { id: "frenzy", name: "Frenzy Charges", noun: "Frenzy Charges?", rule: "Charges" },
  { id: "endurance", name: "Endurance Charges", noun: "Endurance Charges?", rule: "Charges" },
];
export const resource = (id: string) => RESOURCES.find((r) => r.id === id);

/** Things done to enemies or yourself that a gain can depend on. Only used to point at what in the build does them. */
type State = { id: string; name: string; asks: RegExp; does: RegExp; tag?: string };
const STATES: State[] = [
  { id: "engulf", name: "Engulf enemies in Darkness", asks: /\bEngulf/i, does: /Inflicts the Engulfed in Darkness|\bEngulf (?:them|enemies)|Trigger\w* Grasp of Darkness/i },
  { id: "impale", name: "Impale", asks: /\bImpal(?:e|es|ing)\b/i, does: /\bImpales on Hit|Impaling targets|\binflicts? Impale/i },
  { id: "stealth", name: "Enter Stealth", asks: /\benter\w* Stealth|into Stealth/i, does: /^(?!.*\bwhen\b).*\benter Stealth\b|teleport .* in Stealth/i },
  { id: "shade", name: "Create Shades", asks: /\bcreat\w+ Shades|Shade you create/i, does: /\b(?:creat|leav|manifest)ing a Shade\b/i },
  { id: "shock", name: "Shock", asks: /\bShock\b/i, does: /^(?!.*(?:\bif\b|Consume)).*(?:chance to Shock|\bShocks? (?:enemies|targets|on)|inflicts? Shock|Shocking (?:enemies|them))/i },
  { id: "stun", name: "Heavy Stun", asks: /\bHeavy Stun/i, does: /\bmore Stun buildup|\bHeavy Stunning enemies/i },
  { id: "strike", name: "Strike with other skills", asks: /\bStrik(?:e|ing)\b/, does: /$^/, tag: "Strike" },
];

const list = <T,>(v: T[] | undefined): T[] => (Array.isArray(v) ? v : []);
const plain = (t: string) => t.replace(/\[[^\]|]+\|([^\]]+)\]/g, "$1").replace(/[[\]]/g, "");
const sentences = (t = "") => plain(t).replace(/\s*\n\s*/g, " ").split(/(?<=[.!])\s+/).filter(Boolean);
/** "Engulfed in Darkness" is a debuff and "Grasp of Darkness" a skill: neither is the resource. */
const strip = (l: string) => l.replace(/Engulfed in Darkness|(?:them|enemies)( and all nearby enemies)? in Darkness|Grasp of Darkness|Cloak of Darkness/gi, "#").replace(/\bthe Impaler\b/g, "you").replace(/\b(Power|Frenzy|Endurance)(, | and\/or | and | or )(?=(?:Power|Frenzy|Endurance)\b[^.]*\bCharge)/g, "$1 Charge$2");
const has = (r: Resource, l: string) => new RegExp(`\\b${r.noun}\\b`).test(strip(l));

const GAIN = "(?:gain(?:s|ing)?|generat(?:e|es|ing)|grant(?:s|ing)?|regenerat(?:e|es|ing)|build(?:s|ing)?(?: up)?)";
const SPEND = "(?:consum(?:e|es|ing)|expend(?:s|ing)?|spend(?:s|ing)?|sacrific(?:e|es|ing)|drain(?:s|ing)?|reset(?:s|ting)?)";
/** Words that may stand between the verb and the resource. Stops at anything that starts a new thought. */
const GAP = "(?:(?!\\b(?:per|when|if|while|by|as|for|and|or|from|using|on|of|equal|based|instead|the|your|their|to|increased|less|more|effect)\\b)[^.,;:]){0,40}?";
const LOOSE = "(?:(?!\\b(?:per|when|if|while|by|as|for|and|from|using|on|instead)\\b)[^.,;:]){0,40}?";

/** Splits "X when Y" into what happens and what it depends on. */
function parts(l: string): { effect: string; cond: string } {
  let m = l.match(/^(?:When(?:ever)?|If|While|On|After|For (?:each|every)|The next time)\b([^,]*),\s*(.*)$/i);
  if (m) return { effect: m[2], cond: m[1] };
  m = l.match(/^(?:Generating|Gaining|Consuming|Expending)\b(.*?)\b(provides|causes|grants)\b(.*)$/i);
  if (m) return { effect: m[3], cond: m[1] };
  m = l.match(/\b(?:when(?:ever)?|if|after|while|per|for (?:each|every)|on(?= (?:Hit|Kill|Melee|use|spending|consum|expending|Heavy|Culling|Critical)))\b/i);
  if (!m || !m.index) return { effect: l, cond: "" };
  const c = l.indexOf(",", m.index), end = c < 0 ? l.length : c;
  return { effect: l.slice(0, m.index) + l.slice(end), cond: l.slice(m.index, end) };
}

/** What one sentence says about a resource, or undefined when it does not name it. */
export function role(r: Resource, line: string): Role | undefined {
  if (/^Cannot Support\b/i.test(line) || !has(r, line)) return undefined;
  const l = strip(line), R = `\\b${r.noun}\\b`, is = (p: string, t = l) => new RegExp(p, "i").test(t), { effect, cond } = parts(l);
  if (new RegExp(`^Build (?!${r.noun})\\w+ by\\b`).test(l) || /provides a Buff/.test(l)) return "payoff";
  if (is(`generates? [^.]* as ${R}|generates? [\\d.()%-]+ of (?:its|your|their) maximum ${R}`)) return "gain";
  if (/^(?:Allies|Minions|Companions|Enemies|Totems|Skeletal)\b/.test(l) || is("instead of|instead gain")) return "mention";
  if (is(`(?:cannot|no longer) (?:gain|generate|regenerate)[^.]*${R}`) || is(`(?:less|reduced) ${R} (?:gained|generation|from)|less ${R} from`) || is(`${R} drains\\b|drains [\\d.]+ ${R}`)) return "against";
  if (is(`retain\\b[^.]*${R}|not (?:to )?(?:remove|consume|expend)[^.]*(?:${R}|Charge)|not losing ${R}|skip spending ${R}|no inherent loss of ${R}|(?:loss of ${R}|lose ${R})[^.]*slower|${R} loss[^.]*later|${R} Duration`) && !is("while not losing|consume")) return "keep";
  if (is(`(?:not (?:to )?remove each Charge)`)) return "keep";
  if (is(`[+\\d)%][^.]* (?:to|more|increased) maximum ${R}`, effect)) return "cap";
  if (is(`\\bRequires? (?:at least )?(?:one|[\\d()-]+) ${R}|cannot be used until[^.]*${R}|(?:at|have|reaching) maximum ${R}(?:,| you may)`) || (is(`cannot be used until`) && has(r, l))) return "need";
  if (is(`(?:increased|more|faster) ${R} (?:generation|gain)|chance (?:when you gain|to build)[^.]*${R}|additional ${R}`) && !is(`grant[^.]*additional|consum`)) return "rate";
  if (is(`\\bRegenerate [\\d.()%-]+ of your maximum ${R}|${R} regenerat|per ${R} spent Recently`) && is("Regenerat|grants", effect) && !is("^increas")) return "gain";
  const gains = is(`\\b${GAIN}\\b ${GAP}${R}(?! (?:effect|cost|spent|consumed|expended|Duration))`, effect) || is(`\\b${GAIN}\\b ${GAP}${R}(?= (?:when|on|per|if|by)\\b)`, l) && !is(`\\bwhen you gain|'ve gained`);
  const spends = is(`\\b${SPEND}\\b ${LOOSE}${R}|\\ball (?:your )?(?:current )?${R}|${R} cost`, effect) || is(`\\blose all ${R}`, l);
  if (/^Channelling ends/.test(l) || is(`prolonged by ${SPEND} `)) return "spend";
  if (gains && !is(`\\b${SPEND}\\b ${LOOSE}${R}`, effect)) return "gain";
  if (spends) return "spend";
  if (is(`(?:per|each|every|while|if|based on|when|have|had|higher)\\b[^.]*${R}|${R} (?:consumed|expended|spent)|when [^.]*${R}|Every (?:\\w+ )?${R}`) || (cond && has(r, cond))) return "payoff";
  return "mention";
}

/** The sentences of one thing. A numbered line beats the description when both say the same. */
function read(r: Resource, t: Text): Row[] {
  const out: Row[] = [];
  for (const line of list(t.lines).map(plain)) { const k = role(r, line); if (k) out.push({ role: k, line, from: t }); }
  for (const line of sentences(t.desc)) { const k = role(r, line); if (k && !out.some((x) => x.role === k)) out.push({ role: k, line, from: t }); }
  // Gems of the support family describe who they fit first; that is not a need of their own.
  return out.filter((x) => !(x.role === "need" && /^Supports\b/.test(x.line)));
}

const ARMS = /axe|bow|claw|dagger|flail|mace|spear|staff|sword|wand|sceptre|talisman|quiver|shield|focus|buckler/i;
/** A passive that only works with a weapon the character does not hold. */
const wrongArms = (b: Texts, l: string) => { const m = l.match(/\b(Axe|Bow|Claw|Crossbow|Dagger|Flail|Mace|Spear|Quarterstaff|Sword|Wand|Sceptre|Talisman)s?\b/); return !!m && !list(b.weapons).some((w) => w.endsWith(m[1])); };
/** A passive or modifier about something the character does not have at all, such as totems. */
const THINGS = ["Buried Blade", "Totem", "Warcry", "Elemental Infusion", "Minion", "Companion", "Banner", "Shapeshift"];
const wrongThing = (b: Texts, l: string) => { const m = THINGS.find((x) => l.toLowerCase().includes(x.toLowerCase())); return !!m && !b.texts.some((t) => t.used && !t.off && t.kind === "skill" && `${t.name} ${t.tags ?? ""} ${t.desc ?? ""}`.toLowerCase().includes(m.toLowerCase())); };
/** Unique items and base types, read from the reference library. */
export function wearables(ref: { uniques: { kind: string; raw: string }[]; bases: { name: string; type: string; level?: number; hidden?: boolean; implicit?: string }[] }): Text[] {
  const out: Text[] = ref.bases.filter((x) => x.implicit && !x.hidden).map((x) => ({ kind: "base", name: x.name, type: x.type, level: x.level, lines: x.implicit!.split("\n") }));
  for (const u of ref.uniques) {
    const [name, base, ...raw] = u.raw.trim().split("\n"), last = raw.filter((l) => /^(?:Version|Variant):/.test(l)).length, lines: string[] = [];
    for (const l of raw) {
      const v = l.match(/^\{(?:version|variant):([\d,]+)\}/)?.[1];
      if (/^[A-Z][\w ]*:/.test(l) || /^Requires Level/.test(l) || (v && last && !v.split(",").includes(String(last)))) continue;
      const text = l.replace(/^(?:\{[^}]*\})+/, "");
      if (/^[a-z]/.test(text) && lines.length) lines[lines.length - 1] += ` ${text}`; else lines.push(text);
    }
    out.push({ kind: "unique", name, base, type: u.kind, level: Number(u.raw.match(/Requires Level (\d+)|LevelReq: (\d+)/)?.slice(1).find(Boolean) ?? 0), lines });
  }
  return out;
}

const TIER_LEVEL = 4; // Skill gems of tier 13 open at about level 52, support tier 5 at about 60.
export function usable(b: Texts, t: Text): boolean {
  if (t.used) return !t.off;
  if (t.kind === "passive") return !!t.dist && (!t.asc || t.asc === b.ascendancy);
  if (t.lineage && b.level < 65) return false;
  if (t.kind === "support") return list(t.fits).length > 0 && (t.lineage || (t.tier ?? 0) * 12 <= b.level + 11);
  if (t.kind === "skill") {
    if ((t.tier ?? 0) * TIER_LEVEL > b.level) return false;
    const hands = new Set([...list(b.weapons), ...b.texts.filter((x) => x.used && x.weapon).flatMap((x) => x.weapon!.split(", "))]);
    return !t.weapon || /^Any\b/.test(t.weapon) || t.weapon.split(", ").some((w) => hands.has(w));
  }
  if (t.kind === "unique" || t.kind === "base") return (t.level ?? 0) <= b.level && (!ARMS.test(t.type ?? "") || list(b.weapons).some((w) => w.toLowerCase().endsWith(t.type!.toLowerCase())));
  return true;
}
const touched = (b: Texts, r: Resource) => b.texts.some((t) => t.used && !t.off && read(r, t).some((x) => ["need", "gain", "spend", "cap", "rate"].includes(x.role)));

/** The resources this build deals with: something in it needs, spends or makes them. */
export function resources(b: Texts): Resource[] {
  return RESOURCES.filter((r) => (r.own ? b.texts.some((t) => t.used && !t.off && read(r, t).some((x) => x.role === "need")) : touched(b, r)));
}
const banner = (t: Text) => /\bBanner\b/.test(`${t.name} ${t.tags ?? ""}`);

export type Step = { title: string; quote?: string; who: Text[]; resource?: string };
export type Loop = { resource: Resource; rule: string; skills: Text[]; method: string[]; groups: { role: Role; have: Row[]; could: Row[] }[]; mentions: Row[]; caution?: string };

const EFFORT = { support: 0, rune: 1, passive: 2, affix: 3, skill: 4, base: 5, unique: 6, item: 0 } as const;
const key = (x: Row) => x.from.used && x.from.kind !== "passive" ? `${x.role}|${x.from.name}|${x.line}` : `${x.role}|${x.from.kind}|${x.from.kind === "skill" || x.from.kind === "support" ? x.from.name.replace(/ [IV]+$/, "") : x.line.replace(/[\d().-]+/g, "#")}`;

/** Everything about one resource in one build. `skill` narrows a per-skill resource to that skill. */
export function loop(b: Texts, r: Resource, rules: Rule[], skill?: Text): Loop {
  const users = b.texts.filter((t) => t.used && !t.off && t.kind === "skill" && read(r, t).some((x) => x.role === "need" || x.role === "spend" || (x.role === "payoff" && /expended|consumed|spent/i.test(x.line))) && (!r.own || !skill || t.group === skill.group));
  const groups = new Set(users.map((u) => u.group));
  const method = users.flatMap((u) => (r.own ? sentences(u.desc).filter((s) => new RegExp(`^Build ${r.noun}\\b`).test(s)) : []));
  const atMax = method.some((m) => /at maximum/.test(m)), missing = RESOURCES.filter((x) => x.id !== r.id && !touched(b, x));
  const rows: Row[] = [];
  for (const t of b.texts) {
    if (!usable(b, t)) continue;
    // Another skill's own count is no help to this one.
    if (r.own && (t.kind === "skill" ? !t.used || !groups.has(t.group) : t.kind === "support" && !(t.used ? groups.has(t.group) : list(t.fits).some((g) => groups.has(g))))) continue;
    for (const x of read(r, t)) {
      if (/\bBanners?\b/.test(x.line) && !users.some(banner)) continue;
      if (/^Bonded:/.test(x.line)) continue;
      if (r.own && t.kind === "skill" && x.role === "gain") continue; // said once, as the skill's own method
      if (!t.used && t.kind !== "skill" && (wrongArms(b, x.line) || wrongThing(b, x.line))) continue;
      // A gem that spends the resource itself is no help in saving it.
      if (!t.used && ["keep", "rate"].includes(x.role) && read(r, t).some((y) => y.role === "spend")) continue;
      if (!t.used && missing.some((m) => has(m, x.line) || t.kind !== "affix" && list(t.lines).concat(t.desc ?? "").some((l) => /consum|expend|spend/i.test(l) && has(m, l)))) continue;
      rows.push(x);
    }
  }
  const order: Role[] = ["gain", "rate", "cap", "keep", "against", "spend", "payoff"];
  const pack = (l: Row[]) => {
    const best = new Map<string, Row>();
    for (const x of l) {
      const k = key(x), o = best.get(k);
      if (!o) best.set(k, { ...x, also: 1 });
      else if (x.from.kind === "passive" ? (x.from.dist ?? 0) < (o.from.dist ?? 0) : (x.from.tier ?? 0) > (o.from.tier ?? 0)) best.set(k, { ...x, also: (o.also ?? 1) + 1 });
      else o.also = (o.also ?? 1) + 1;
    }
    return [...best.values()].sort((p, q) => EFFORT[p.from.kind] - EFFORT[q.from.kind] || (p.from.dist ?? 0) - (q.from.dist ?? 0) || (p.from.name ?? "").localeCompare(q.from.name ?? "") || 0);
  };
  return {
    resource: r, rule: plain(rules.find((k) => k.name === r.rule)?.description ?? ""), skills: users, method,
    groups: order.map((k) => ({ role: k, have: pack(rows.filter((x) => x.from.used && x.role === k)), could: ["gain", "rate", "cap", "keep"].includes(k) ? pack(rows.filter((x) => !x.from.used && x.role === k)) : [] })).filter((g) => g.have.length || g.could.length),
    mentions: pack(rows.filter((x) => x.from.used && x.role === "mention")),
    caution: atMax ? "This skill builds up while another resource is already full, so a higher maximum there can slow it down." : undefined,
  };
}

/** "Impaling them grants the Impaler 1 Darkness", with the name of what "them" are. */
export const ways = (r: Resource, rules: Rule[]) => fromRules(r, rules).map((f) => `${f.rule}: ${(f.line.split(/, and /).find((c) => has(r, c)) ?? f.line).replace(/^./, (c) => c.toUpperCase())}`);
const does = (b: Texts, s: State) => { const seen = new Set<string>(); return b.texts.filter((t) => t.used && !t.off && (t.kind === "skill" && ((s.tag && (t.tags ?? "").split(", ").includes(s.tag)) || [...sentences(t.desc), ...list(t.lines)].some((l) => s.does.test(l))) && !seen.has(t.part ?? t.name) && seen.add(t.part ?? t.name))); };
/** The rule that turns one thing into another often sits in the glossary, not on a gem: "Impaling them grants the Impaler 1 Darkness". */
const fromRules = (r: Resource, rules: Rule[]) => rules.filter((k) => k.name !== r.rule && !RESOURCES.some((x) => x.rule === k.name) && !/DNT|<</.test(k.name)).flatMap((k) => sentences(k.description).filter((s) => role(r, s) === "gain" && !/monster/i.test(s)).map((s) => ({ rule: k.name, line: s })));

/** How a skill's cost gets filled, in the order it happens in play. Every step names what in the build does it. */
export function steps(b: Texts, skill: Text, rules: Rule[]): Step[] {
  const need = RESOURCES.find((r) => read(r, skill).some((x) => x.role === "need"));
  if (!need) return [];
  const out: Step[] = [], seen = new Set<string>();
  const method = sentences(skill.desc).find((s) => new RegExp(`^Build ${need.noun}\\b`).test(s));
  const state = (text: string, quote?: string) => { for (const s of STATES) if (s.asks.test(text) && !seen.has(s.id)) { seen.add(s.id); const who = does(b, s).filter((t) => s.tag ? t.name !== skill.name : true); out.push({ title: s.name, quote, who }); } };
  if (method) {
    const how = method.replace(new RegExp(`^Build ${need.noun} by `), "");
    const via = RESOURCES.find((r) => r.id !== need.id && has(r, how));
    if (via) {
      for (const f of fromRules(via, rules)) { state(`${f.rule} ${f.line}`); const at = out[out.length - 1]; if (at) at.quote = ways(via, rules).find((w) => w.startsWith(f.rule)); }
      const gives = b.texts.flatMap((t) => (t.used && !t.off && t.name !== skill.name ? read(via, t).filter((x) => x.role === "gain") : []));
      out.push({ title: `Gain ${via.name}`, resource: via.id, who: [...new Map(gives.map((x) => [x.from.part ?? x.from.name, x.from])).values()] });
    } else state(how);
  }
  const line = read(need, skill).find((x) => x.role === "need")!.line;
  out.push({ title: `Fill ${need.name}`, quote: method, resource: need.id, who: [...new Map(loop(b, need, rules, skill).groups.filter((x) => ["gain", "rate", "keep"].includes(x.role)).flatMap((x) => x.have).map((x) => [x.from.name, x.from])).values()] }, { title: `Use ${skill.name}`, quote: line, who: [skill] });
  return out;
}

/** What a skill needs, spends and gives, for the resources it names. */
export function touches(b: Texts, skill: Text): { resource: Resource; rows: Row[] }[] {
  const all = b.texts.filter((t) => t.used && !t.off && t.group === skill.group && t.kind !== "item" && t.kind !== "passive");
  return RESOURCES.map((r) => ({ resource: r, rows: all.flatMap((t) => read(r, t)).filter((x) => x.role !== "mention") })).filter((x) => x.rows.length);
}
/** What a skill sets up that something else in the build waits for. */
export function setsUp(b: Texts, skill: Text, rules: Rule[]): { title: string; line?: string; who: Row[] }[] {
  const mine = b.texts.filter((t) => t.used && t.group === skill.group && t.kind === "skill"), out: { title: string; line?: string; who: Row[] }[] = [];
  for (const s of STATES) {
    if (s.tag || !does(b, s).some((t) => mine.includes(t))) continue;
    const who: Row[] = [];
    for (const t of b.texts) if (t.used && !t.off && t.group !== skill.group || t.used && (t.kind === "passive" || t.kind === "item")) for (const l of list(t.lines)) if (s.asks.test(l) && !s.does.test(l) && !who.some((w) => w.line === l)) who.push({ role: "payoff", line: l, from: t });
    const rule = RESOURCES.flatMap((r) => fromRules(r, rules)).find((f) => s.asks.test(`${f.rule} ${f.line}`));
    if (who.length || rule) out.push({ title: s.name, line: rule?.line, who });
  }
  return out;
}
