import Link from "next/link";
import { PickBuild, Settings } from "@/components/actions";
import { Defences, Facts, Fixes } from "@/components/bits";
import { Pic } from "@/components/icon";
import { Doll, GemPic, NodeChip, slotName } from "@/components/pics";
import { Viewing } from "@/components/viewing";
import { blindSpots, check } from "@/lib/checks";
import { current } from "@/lib/current";
import { day, whole } from "@/lib/format";
import { slug } from "@/lib/howview";
import { portrait } from "@/lib/icons";
import type { Skill } from "@/lib/types";
export const metadata = { title: "Overview" };

const RAW: [string, [string, string][]][] = [
  ["Defence", [["Life", "Life"], ["EnergyShield", "Energy Shield"], ["Ward", "Runic Ward"], ["Armour", "Armour"], ["Evasion", "Evasion"], ["EvadeChance", "Chance to evade %"], ["DeflectChance", "Chance to deflect %"], ["EffectiveBlockChance", "Block chance %"], ["PhysicalDamageReduction", "Physical reduction %"], ["LifeRegenRecovery", "Life regeneration per second"]]],
  ["Damage", [["TotalDPS", "Hit damage per second"], ["PoisonDPS", "Poison per second"], ["BleedDPS", "Bleed per second"], ["IgniteDPS", "Ignite per second"], ["AverageDamage", "Average hit"], ["Speed", "Uses per second"], ["CritChance", "Critical hit chance %"], ["CritMultiplier", "Critical hit multiplier"], ["HitChance", "Hit chance %"]]],
  ["Resources", [["Mana", "Mana"], ["ManaRegenRecovery", "Mana regeneration per second"], ["ManaPerSecondCost", "Mana spent per second"], ["Spirit", "Spirit"], ["SpiritUnreserved", "Spirit free"], ["Str", "Strength"], ["Dex", "Dexterity"], ["Int", "Intelligence"]]],
];
export default async function Page({ searchParams }: { searchParams: Promise<{ b?: string }> }) {
  const { snap, builds, options } = await current((await searchParams).b);
  if (!snap) return <p>No build yet. <Link href="/builds">Add one</Link></p>;
  const latest = builds.find((x) => x.id === snap.build)?.versions[0];
  const b = snap.summary, s = b.stats, fixes = check(b), blind = blindSpots(b);
  const asc = b.notables.filter((n) => n.ascendancy), notables = b.notables.filter((n) => !n.ascendancy), small = b.small ?? [];
  // The skill the damage is for comes first, then the ones with the most supports.
  const skills = [...b.skills].sort((x, y) => Number(y.index === b.mainGroup) - Number(x.index === b.mainGroup) || y.gems.length - x.gems.length);
  const act = (k: Skill) => k.gems.filter((g) => !g.support), sup = (k: Skill) => k.gems.filter((g) => g.support), linked = skills.filter((k) => sup(k).length || k.index === b.mainGroup), bare = skills.filter((k) => !linked.includes(k));
  const howTo = (k: Skill) => { const g = act(k).find((x) => x.enabled); return g && k.enabled ? <Link className="quiet" href={`/how?b=${snap.id}&of=${slug(g.name)}`} title={`How ${g.name} works`}>{k.name || g.name}</Link> : k.name || "Unnamed"; };
  return <>
    <header className="top"><div className="who"><Pic src={portrait(b.class, b.ascendancy)} name={snap.name} size={52} /><div><h1>{snap.name}</h1><p className="soft">Level {b.level} {b.ascendancy === "None" ? b.class : b.ascendancy}</p></div></div>
      {!snap.owner && <Settings id={snap.id} enemy={b.enemy} mainGroup={b.mainGroup} penalty={b.resistancePenalty} skills={b.skills.map((k) => ({ index: k.index, name: k.name || "Unnamed" }))} />}
      <div className="row"><PickBuild value={snap.build} options={options} /><Link className="btn" href="/builds">Manage</Link></div></header>
    <Viewing snap={snap} at="/build" />
    {snap.demo && <p className="notice">This is a sample character I made so the pages have something to show. <Link href="/builds">Add yours</Link> and it takes over.</p>}
    {latest && latest.id !== snap.id && <p className="notice">This is the version from {day(snap.createdAt)}. <Link href="/build">Show the latest</Link></p>}
    <Facts b={b} />
    <div className="loadout"><div className="stack wide"><section><h2>Gear</h2><Doll items={b.items} /></section><section><h2>Defences</h2><Defences s={s} enemy={b.enemy} /></section></div>
      <div className="stack wide"><section><h2>Fix next</h2>{fixes.length ? <Fixes list={fixes} /> : <p className="soft">All caps and requirements are met. Look at Upgrades for more damage or life.</p>}</section>
      <section><h2>Skills</h2><div className="skills">{linked.map((k) => <div key={k.index} className={`skillrow ${k.index === b.mainGroup ? "main" : ""} ${k.enabled ? "" : "off"}`}><span className="with">{act(k).map((g, n) => <GemPic key={n} g={g} />)}</span>
          <div><b>{howTo(k)}</b><span className="small dim">{k.index === b.mainGroup ? "Main, level " : "Level "}{act(k).map((g) => g.level).join(" and ")}</span></div>
          <span className="sup">{sup(k).map((g, n) => <GemPic key={n} g={g} />)}</span></div>)}</div>
        {bare.length > 0 && <div className="nodes bare">{bare.map((k) => <span className={`node plain ${k.enabled ? "" : "off"}`} key={k.index}>{act(k).map((g, n) => <GemPic key={n} g={g} size={30} />)}<span>{howTo(k)}{k.slot && <small className="dim">{slotName(k.slot)}</small>}</span></span>)}</div>}</section>
      <section><div className="row between"><h2>Passives <span className="small dim">{b.points.used} points, {b.points.ascendancy} ascendancy</span></h2><label className="row small soft"><input type="checkbox" className="names" /> Show all names</label></div>
        <div className="groups">{([["Ascendancy", asc, undefined], ["Keystones", b.keystones, "Keystone"], ["Notables", notables, "Notable"]] as const).map(([t, list, kind]) => list.length > 0 && <div key={t}><span className="small dim">{t}</span><div className={`nodes ${kind === "Notable" ? "icons" : ""}`}>{list.map((n) => <NodeChip key={n.id} n={n} kind={kind} />)}</div></div>)}
          {small.length > 0 && <div><span className="small dim">Small, {small.reduce((t, n) => t + (n.count ?? 1), 0)}</span><div className="nodes icons tiny">{small.map((n) => <NodeChip key={n.id} n={n} kind="Small passive" />)}</div></div>}</div></section></div></div>
    <p className="small dim">Hover or tap any picture for details. Pictures: PoE2 Wiki and Path of Building, art by Grinding Gear Games.</p>
    {blind.length > 0 && <details><summary>{blind.length} thing{blind.length > 1 ? "s" : ""} the engine cannot read, so the numbers leave them out</summary><ul className="soft">{blind.map((x) => <li key={x}>{x}</li>)}</ul></details>}
    <details><summary>All the raw numbers</summary><div className="grid" style={{ marginTop: 12 }}>{RAW.map(([t, rows]) => <div key={t}><h3>{t}</h3><table><tbody>{rows.map(([k, l]) => s[k] !== undefined && <tr key={k}><td>{l}</td><td className="r">{s[k] < 100 && s[k] % 1 ? s[k].toFixed(1) : whole(s[k])}</td></tr>)}</tbody></table></div>)}</div></details>
  </>;
}
