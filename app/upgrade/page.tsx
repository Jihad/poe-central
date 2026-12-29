import { PickBuild } from "@/components/actions";
import { Pic } from "@/components/icon";
import { Viewing } from "@/components/viewing";
import { current } from "@/lib/current";
import { Upgrades } from "./upgrades";
export const metadata = { title: "Upgrades" };
export default async function Page({ searchParams }: { searchParams: Promise<{ b?: string }> }) {
  const { snap, options } = await current((await searchParams).b);
  if (!snap) return <p>No build yet.</p>;
  const b = snap.summary;
  const main = b.skills.find((k) => k.index === b.mainGroup), act = main?.gems.find((g) => !g.support);
  return <><header className="top"><div className="who">{act && <Pic src={act.icon} name={act.name} size={44} />}<div><h1>Upgrades</h1><p className="soft">Damage is for {main?.name} on {snap.name}.</p></div></div><PickBuild value={snap.build} options={options} /></header>
    <Viewing snap={snap} at="/upgrade" />
    <Upgrades key={`${snap.id}:${b.mainGroup}:${b.enemy}`} build={snap.id} level={b.level} items={b.items} name={snap.name} /></>;
}
