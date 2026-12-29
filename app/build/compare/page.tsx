import Link from "next/link";
import { PickVersion } from "@/components/actions";
import { Glyph } from "@/components/glyph";
import { GemPic, NodeChip, Slot, slotName } from "@/components/pics";
import { current, open } from "@/lib/current";
import { listFriends } from "@/lib/db";
import { day, pct, signed, whole } from "@/lib/format";
import type { Item, Skill, Stats } from "@/lib/types";
export const metadata = { title: "Compare" };
const ROWS: [string, string, Glyph, "pct" | "pts"][] = [["Damage", "Damage per second", "damage", "pct"], ["TotalEHP", "Effective hit points", "ehp", "pct"], ["Life", "Life", "life", "pct"], ["EnergyShield", "Energy Shield", "es", "pct"], ["Evasion", "Evasion", "evasion", "pct"], ["Armour", "Armour", "armour", "pct"], ["PhysicalMaximumHitTaken", "Physical hit you survive", "physical", "pct"],
  ["FireResist", "Fire resistance", "fire", "pts"], ["ColdResist", "Cold resistance", "cold", "pts"], ["LightningResist", "Lightning resistance", "lightning", "pts"], ["ChaosResist", "Chaos resistance", "chaos", "pts"], ["Mana", "Mana", "mana", "pct"], ["Spirit", "Spirit", "spirit", "pct"], ["EffectiveMovementSpeedMod", "Movement speed", "speed", "pct"]];
type Row = { k: string; l: string; g: Glyph; a: string; b: string; d: number; text: string };
function rows(A: Stats, B: Stats): Row[] {
  return ROWS.flatMap(([k, l, g, kind]) => { const a = A[k] ?? 0, b = B[k] ?? 0; if (!a && !b) return []; const sp = k === "EffectiveMovementSpeedMod", d = kind === "pts" ? b - a : sp ? Math.round((b - a) * 100) : pct(b, a), f = (n: number) => sp ? `${Math.round(n * 100)}%` : whole(n) + (kind === "pts" ? "%" : "");
    return [{ k, l, g, a: f(a), b: f(b), d, text: Math.abs(d) < 0.05 ? "same" : !a ? "new" : kind === "pts" || sp ? `${d > 0 ? "+" : "\u2212"}${Math.abs(d)}` : b > a * 4 ? `${Math.round(b / a)}×` : signed(d) }]; });
}
const Table = ({ list, a, b }: { list: Row[]; a: string; b: string }) => <table className="cmp"><thead><tr><th>Stat</th><th className="r">{a}</th><th className="r">{b}</th><th className="r">Difference</th></tr></thead><tbody>{list.map((r) =>
  <tr key={r.k}><td><span className="with"><Glyph g={r.g} />{r.l}</span></td><td className="r soft">{r.a}</td><td className="r">{r.b}</td><td className={`r ${r.d > 0.05 ? "good" : r.d < -0.05 ? "bad" : "dim"}`}>{r.text}</td></tr>)}</tbody></table>;
export default async function Page({ searchParams }: { searchParams: Promise<{ a?: string; b?: string }> }) {
  const q = await searchParams, { user, builds, snap } = await current(q.b);
  if (!snap) return <p>No build yet.</p>;
  // Without a choice: the version before this one, or else another character, their own first.
  const all = builds.flatMap((x) => x.versions), library = [...builds.map((x) => ({ ...x, group: undefined as string | undefined })), ...listFriends(user.id).flatMap((f) => f.builds.map((x) => ({ ...x, group: f.name })))], own = library.find((x) => x.id === snap.build)?.versions ?? [], before = own[own.findIndex((x) => x.id === snap.id) + 1];
  const time = (iso: string) => `${day(iso)}, ${new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
  const options = library.flatMap((x) => x.versions.map((v, n) => ({ id: v.id, mine: x.mine, group: x.group, label: n ? `${x.name}, ${time(v.createdAt)}` : x.name })));
  const older = (q.a && await open(+q.a, user.id)) || (await open((before ?? all.find((x) => x.build !== snap.build))?.id ?? snap.id, user.id))!;
  const A = older.summary, B = snap.summary, stats = rows(A.stats, B.stats), half = Math.ceil(stats.length / 2);
  const slots = [...new Set([...B.items, ...A.items].map((i) => i.slot))].filter((s) => !s.startsWith("Jewel"));
  const at = (s: typeof A, slot: string): Item => s.items.find((i) => i.slot === slot) ?? { slot };
  const gear = slots.map((slot) => ({ slot, was: at(A, slot), now: at(B, slot) })).filter((g) => g.now.raw !== g.was.raw);
  const jewels = (s: typeof A, o: typeof A) => s.items.filter((i) => i.slot.startsWith("Jewel") && !o.items.some((x) => x.raw === i.raw)), ja = jewels(A, B), jb = jewels(B, A);
  // Skills are matched by their active gems, so moving a skill around does not count as a change.
  const key = (k: Skill) => k.gems.filter((g) => !g.support).map((g) => g.name).join("+"), sup = (k?: Skill) => k?.gems.filter((g) => g.support) ?? [];
  const pairs = [...new Set([...B.skills, ...A.skills].map(key))].map((id) => ({ id, was: A.skills.find((k) => key(k) === id), now: B.skills.find((k) => key(k) === id) }))
    .map((p) => ({ ...p, added: sup(p.now).filter((g) => !sup(p.was).some((x) => x.name === g.name)), gone: sup(p.was).filter((g) => !sup(p.now).some((x) => x.name === g.name)) }));
  const only = (l: "was" | "now") => pairs.filter((p) => p[l] && !p[l === "was" ? "now" : "was"]), changed = pairs.filter((p) => p.was && p.now && (p.added.length || p.gone.length));
  const nodes = (s: typeof A) => [...s.keystones.map((n) => ({ n, kind: "Keystone" })), ...s.notables.map((n) => ({ n, kind: n.ascendancy ?? "Notable" }))];
  const gained = nodes(B).filter((x) => !nodes(A).some((y) => y.n.name === x.n.name)), lost = nodes(A).filter((x) => !nodes(B).some((y) => y.n.name === x.n.name));
  const skillOf = (s: typeof A) => s.skills.find((k) => k.index === s.mainGroup)?.name ?? "the main skill";
  const act = (k: Skill) => k.gems.filter((g) => !g.support);
  const Side = ({ name, skills, items, passives, tone }: { name: string; skills: Skill[]; items: Item[]; passives: typeof gained; tone: "good" | "bad" }) => <section><h2>Only in {name}</h2>
    {skills.length > 0 && <div className="nodes">{skills.map((k) => <span className="node plain" key={k.index}>{act(k).map((g, n) => <GemPic key={n} g={g} size={30} />)}<span>{k.name}</span></span>)}</div>}
    {items.length > 0 && <div className="also"><span className="small dim">Jewels</span>{items.map((i) => <Slot key={i.slot} i={i} small />)}</div>}
    {passives.length > 0 && <div className="nodes tone">{passives.map((x) => <NodeChip key={x.n.id} n={x.n} kind={x.kind} tone={tone} />)}</div>}{!skills.length && !items.length && !passives.length && <p className="soft">Nothing.</p>}</section>;
  // Two versions of one character changed; two characters differ.
  const same = older.build === snap.build, na = same ? `Version of ${day(older.createdAt)}` : older.name, nb = same ? (own[0]?.id === snap.id ? "Latest" : `Version of ${day(snap.createdAt)}`) : snap.name;
  return <><header className="top"><h1>Compare</h1>
    <div className="row"><PickVersion name="a" label="First build" value={older.id} options={options} /><span className="soft">with</span><PickVersion name="b" label="Second build" value={snap.id} options={options} /></div></header>
    {older.id === snap.id ? <p className="notice">Pick two different builds. <Link href="/builds">Add another</Link> if there is only one so far.</p> : <>
      <p className="soft">{A.enemy !== B.enemy || A.resistancePenalty !== B.resistancePenalty ? "Careful: these two builds use different enemy or penalty settings, so the numbers are not on equal terms. " : ""}Damage is for {skillOf(A)} in {na} and {skillOf(B)} in {nb}.</p>
      <div className="split even"><Table list={stats.slice(0, half)} a={na} b={nb} /><Table list={stats.slice(half)} a={na} b={nb} /></div>
      <section><h2>{same ? "Gear that changed" : "Different gear"}</h2>{gear.length ? <div className="swaps">{gear.map((g) => <div className="swap" key={g.slot}><Slot i={g.was} small /><span className="dim" aria-hidden>→</span><Slot i={g.now} small /><div><span className="small dim">{slotName(g.slot)}</span><span className={g.now.rarity}>{g.now.name ?? "Empty"}</span><span className="small soft">{same ? "was" : `${na}:`} {g.was.name ?? "empty"}</span></div></div>)}</div> : <p className="soft">Same gear.</p>}</section>
      {changed.length > 0 && <section><h2>{same ? "Supports that changed" : "Same skill, different supports"}</h2><div className="skills">{changed.map((p) => <div className="skillrow" key={p.id}><span className="with">{act(p.now!).map((g, n) => <GemPic key={n} g={g} />)}</span><div><b>{p.now!.name}</b></div>
        <span className="sup">{p.gone.length > 0 && <><span className="bad small">{same ? "out" : "only " + na}</span>{p.gone.map((g) => <GemPic key={g.name} g={g} />)}</>}{p.added.length > 0 && <><span className="good small">{same ? "in" : "only " + nb}</span>{p.added.map((g) => <GemPic key={g.name} g={g} />)}</>}</span></div>)}</div></section>}
      <div className="split even"><Side name={na} skills={only("was").map((p) => p.was!)} items={ja} passives={lost} tone="bad" /><Side name={nb} skills={only("now").map((p) => p.now!)} items={jb} passives={gained} tone="good" /></div></>}</>;
}
