import { check } from "@/lib/checks";
import { current } from "@/lib/current";
import { host, listFriends, readSnapshot } from "@/lib/db";
import { portrait } from "@/lib/icons";
import type { Build } from "@/lib/types";
import { Builds } from "./builds";
export const metadata = { title: "Builds" };
export default async function Page() {
  const { user, builds } = await current(), face = (b: Build) => portrait(b.versions[0].class, b.versions[0].ascendancy), runs = host();
  const friends = listFriends(user.id).map((f) => ({ ...f, builds: f.builds.map((b) => { const s = readSnapshot(b.versions[0].id, user.id); return { ...b, face: face(b), fixes: s ? check(s.summary).length : 0 }; }) }));
  return <><header className="stack tight"><h1>Builds</h1><p className="soft">The build in use is what every My Build page is about.{runs && runs.id !== user.id && ` ${runs.name} runs this site and can look at your builds to help, but cannot change them.`}</p></header>
    <Builds list={builds.map((b) => ({ ...b, face: face(b) }))} friends={friends} /></>;
}
