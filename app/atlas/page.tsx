import { Act } from "@/components/actions";
import { getMarket } from "@/lib/market";
import { day } from "@/lib/format";
import { library } from "@/lib/reference";
import { Atlas } from "./atlas";
export const metadata = { title: "Currency atlas" };
export default async function Page() {
  const lib = library(), m = await getMarket();
  const prices = Object.fromEntries((m?.prices ?? []).map((p) => [p.name, { d: p.divine, i: p.image, c: p.change }]));
  return <><header className="stack"><h1>Currency atlas</h1><p className="lede">{lib.items.length} currencies and materials. Group them by where they drop, what they do, or what they are worth.</p></header>
    <Atlas items={lib.items} prices={prices} rates={m?.perDivine ?? { exalted: 0, chaos: 0 }} />
    <footer className="stack small dim"><p>Facts from the <a href="https://www.poe2wiki.net" target="_blank" rel="noreferrer">PoE2 community wiki</a> (CC BY-NC-SA){lib.fetchedAt ? `, read ${day(lib.fetchedAt)}` : ", not downloaded yet"}. {m ? `Prices from poe.ninja, ${m.league}.` : "Prices could not be loaded."} "General drops" means the wiki lists no special source.</p><div><Act url="/api/library" className="btn mini" done="Up to date">Update from the wiki</Act></div></footer></>;
}
