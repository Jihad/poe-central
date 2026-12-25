import { current } from "@/lib/current";
import { portrait } from "@/lib/icons";
import { Builds } from "./builds";
export const metadata = { title: "Builds" };
export default async function Page() {
  const { builds } = await current();
  return <><header className="stack tight"><h1>Builds</h1><p className="soft">The build in use is what every My Build page is about.</p></header>
    <Builds list={builds.map((b) => ({ ...b, face: portrait(b.versions[0].class, b.versions[0].ascendancy) }))} /></>;
}
