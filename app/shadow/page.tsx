import { engineStatus } from "@/lib/engine";
import { gemIcon, itemIcon, nodeIcon } from "@/lib/icons";
import { obtainable, reference } from "@/lib/reference";
import { Codex } from "./codex";
export const metadata = { title: "Shadow codex" };
export default function Page() {
  const r = reference();
  const asc = r.ascendancies.filter((a) => a.class === "Shadow").map((a) => ({ ...a, nodes: a.nodes.map((n) => ({ ...n, icon: nodeIcon(n.icon) })) }));
  // Dexterity and Intelligence together is the Shadow's gem colour; daggers and traps are the class weapons.
  const gems = r.gems.filter((g) => obtainable(g) && !g.support && (/Dagger/.test(g.weapon ?? "") || g.tags.includes("trap") || (g.dex > 0 && g.int > 0 && g.str === 0))).sort((a, b) => (a.tier || 99) - (b.tier || 99) || a.name.localeCompare(b.name))
    .filter((g, i, all) => all.findIndex((x) => x.name === g.name) === i);
  const uniques = r.uniques.filter((u) => u.kind === "dagger" || /^Shroud|\b(Dagger|Traps?|Stealth|Ambush\w*|Shades?|Impal\w+)\b/m.test(u.raw)).map((u) => { const l = u.raw.split("\n").map((x) => x.replace(/\{[^}]*\}/g, "").trim()).filter(Boolean);
    return { name: l[0], base: l[1], icon: itemIcon(l[0], l[1], "UNIQUE"), kind: u.kind, mods: l.slice(2).filter((x) => !/^(League|Implicits|Variant|Source|Requires|LevelReq|Selected|Has Alt|Sockets|Limited|Radius|Upgrade)\b/.test(x)) }; });
  return <><header className="stack"><h1>Shadow codex</h1><p className="lede">Both ascendancies, the class skills and the uniques that care about daggers, traps, stealth and shades.</p></header>
    <Codex asc={asc} gems={gems.map(({ id, name, type, tagString, tier, weapon, description }) => ({ id, name, type, tagString, tier, weapon, description, icon: gemIcon(name, false) }))} uniques={uniques} />
    <p className="small dim">Text comes from the game data in Path of Building {engineStatus().version}. Hotfixes can be a few days ahead of it.</p></>;
}
