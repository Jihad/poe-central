import { Act } from "@/components/actions";
import { ago, whole } from "@/lib/format";
import { getMarket } from "@/lib/market";
import { MarketTable } from "./table";
export const metadata = { title: "Market" };
export default async function Page() {
  const m = await getMarket();
  return <><header className="stack"><h1>Market</h1>{m && <p className="lede">Currency exchange prices for {m.league}, read {ago(m.fetchedAt)}.</p>}</header>
    {m ? <><dl className="facts"><div><dt>1 Divine Orb</dt><dd>{whole(m.perDivine.exalted)} ex<small>Exalted Orbs</small></dd></div><div><dt>1 Divine Orb</dt><dd>{m.perDivine.chaos.toFixed(1)} chaos<small>Chaos Orbs</small></dd></div></dl>
      <MarketTable prices={m.prices} rates={m.perDivine} league={m.league} leagues={m.leagues} />{m.failed.length > 0 && <p className="notice">Could not refresh: {m.failed.join(", ")}. Older prices are shown.</p>}
      <footer className="row small dim"><span>Prices from <a href="https://poe.ninja" target="_blank" rel="noreferrer">poe.ninja</a>, which updates about once an hour.</span><Act url="/api/market" data={{ league: m.league }} className="btn mini">Refresh</Act></footer></>
      : <div className="stack"><p className="notice">Prices could not be loaded. Check your connection.</p><div><Act url="/api/market">Try again</Act></div></div>}</>;
}
