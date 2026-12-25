import Link from "next/link";
import { Facts, Fixes } from "@/components/bits";
import { Glyph } from "@/components/glyph";
import { Doll } from "@/components/pics";
import { Icon } from "@/components/icon";
import { check } from "@/lib/checks";
import { current } from "@/lib/current";
import { signedIn } from "@/lib/auth";
import { listPlan } from "@/lib/db";
import { ago, price, signed } from "@/lib/format";
import { getMarket } from "@/lib/market";

export default async function Page() {
  const user = await signedIn();
  const [{ snap }, m] = await Promise.all([current().catch(() => ({ snap: null })), getMarket()]);
  const plan = listPlan(user.id).filter((p) => !p.done).slice(0, 5);
  // Only well-traded items, so one odd sale does not lead the list.
  const movers = (m?.prices ?? []).filter((p) => p.volume > 200 && p.divine * m!.perDivine.exalted > 1).sort((a, b) => Math.abs(b.change) - Math.abs(a.change)).slice(0, 6);
  const fixes = snap ? check(snap.summary) : [];
  return <>
    {snap ? <><header className="stack"><h1 className="with">{fixes[0] && <Glyph g={fixes[0].glyph} size={32} />}{fixes[0] ? fixes[0].title : `${snap.name} has no open problems`}</h1>
      <p className="lede">{fixes[0] ? `The first thing to look at on ${snap.name}. ${fixes[0].why}` : "Look at Upgrades for the next gain."}</p>
      {snap.demo && <p className="notice">You are looking at a sample Shadow. <Link href="/builds">Add your own build</Link> to replace it.</p>}</header>
      <Facts b={snap.summary} /></>
      : <header className="stack"><h1>PoE Central</h1><p className="notice error">The calculation engine is not ready. Run <code>npm run setup</code> in the project folder, then reload.</p></header>}
    <div className="split">
      <section className="stack"><div className="row between"><h2>Then this</h2><Link href="/build">Full overview</Link></div>{fixes.length > 1 ? <Fixes list={fixes.slice(1, 4)} /> : <p className="soft">Nothing else stands out.</p>}{snap && <><h2>{snap.name} wears</h2><Doll items={snap.summary.items} /></>}</section>
      <div className="stack" style={{ gap: 34 }}>
        <section className="stack"><div className="row between"><h2>Your plan</h2><Link href="/plan">Open plan</Link></div>{plan.length ? <ul className="plain stack tight">{plan.map((p) => <li key={p.id}>{p.title}</li>)}</ul> : <p className="soft">Empty. Add steps from Overview or Upgrades.</p>}</section>
        <section className="stack"><div className="row between"><h2>Prices moving</h2><Link href="/market">Market</Link></div>
          {m ? <><table><tbody>{movers.map((p) => <tr key={p.name}><td><span className="row" style={{ flexWrap: "nowrap" }}><Icon src={p.image} name={p.name} />{p.name}</span></td><td className="r">{price(p.divine, m.perDivine)}</td><td className={`r ${p.change > 0 ? "good" : "bad"}`}>{signed(p.change, 0)}</td></tr>)}</tbody></table><p className="small dim">{m.league}, change over 7 days, read {ago(m.fetchedAt)}</p></> : <p className="soft">Prices could not be loaded.</p>}</section></div></div></>;
}
