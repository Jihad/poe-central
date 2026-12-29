import Link from "next/link";
import { current } from "@/lib/current";
import { How } from "./how";
export const metadata = { title: "How it works" };
export default async function Page({ searchParams }: { searchParams: Promise<{ of?: string }> }) {
  const q = await searchParams, { snap } = await current();
  if (!snap) return <p>No build yet. <Link href="/builds">Add one</Link></p>;
  return <><header className="top"><div><h1>How it works</h1><p className="soft">Pick a skill or resource to see what feeds it in {snap.name}, and what else could.</p></div></header>
    <How key={`${snap.id}:${snap.summary.mainGroup}:${snap.summary.enemy}`} build={snap.id} of={q.of ?? ""} enemy={snap.summary.enemy} /></>;
}
