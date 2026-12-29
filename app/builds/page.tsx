import { check } from "@/lib/checks";
import { current } from "@/lib/current";
import { listBuilds, listFriends, readSnapshot } from "@/lib/db";
import { portrait } from "@/lib/icons";
import type { Build } from "@/lib/types";
import { Builds } from "./builds";
export const metadata = { title: "Builds" };
export default async function Page() {
  const { user } = await current(), builds = listBuilds(user.id), face = (b: Build) => portrait(b.versions[0].class, b.versions[0].ascendancy);
  const friends = listFriends(user.id).map((f) => ({ ...f, builds: f.builds.map((b) => { const s = readSnapshot(b.versions[0].id, user.id); return { ...b, face: face(b), fixes: s ? check(s.summary).length : 0 }; }) }));
  return <><header className="stack tight"><h1>Builds</h1><p className="soft">Open one, and every page is about it until you choose another. Everyone here can look at each other's builds, but only change their own.</p></header>
    <Builds list={builds.map((b) => ({ ...b, face: face(b) }))} friends={friends} /></>;
}
