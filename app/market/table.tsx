"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { call, message } from "@/components/client";
import { Icon, Spark } from "@/components/icon";
import { price, signed } from "@/lib/format";
import type { Price } from "@/lib/types";
export function MarketTable({ prices, rates, league, leagues }: { prices: Price[]; rates: { exalted: number; chaos: number }; league: string; leagues: string[] }) {
  const router = useRouter();
  const [cat, setCat] = useState("Currency"), [q, setQ] = useState(""), [sort, setSort] = useState<"divine" | "change" | "volume">("divine"), [limit, setLimit] = useState(40), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [n, setN] = useState("1"), [from, setFrom] = useState("Divine Orb"), [to, setTo] = useState("Exalted Orb");
  const cats = useMemo(() => [...new Set(prices.map((p) => p.category))], [prices]);
  const rows = prices.filter((p) => q ? p.name.toLowerCase().includes(q.toLowerCase()) : p.category === cat).sort((a, b) => b[sort] - a[sort]);
  const val = (x: string) => prices.find((p) => p.name === x)?.divine ?? 0, out = val(to) ? (Number(n) * val(from)) / val(to) : 0;
  const names = useMemo(() => prices.map((p) => p.name).sort(), [prices]);
  return <div className="stack" style={{ gap: 24 }}>
    <section className="panel stack"><h2>Convert</h2><div className="row end"><label className="field">Amount<input inputMode="decimal" size={6} value={n} onChange={(e) => setN(e.target.value)} /></label>
      <label className="field">From<input list="cur" value={from} onChange={(e) => setFrom(e.target.value)} /></label><label className="field">To<input list="cur" value={to} onChange={(e) => setTo(e.target.value)} /></label><datalist id="cur">{names.map((x) => <option key={x} value={x} />)}</datalist>
      <p style={{ paddingBottom: 8 }}>{out > 0 ? <strong className="num">{out >= 100 ? Math.round(out).toLocaleString("en-US") : +out.toPrecision(3)} {to}</strong> : <span className="soft">Pick two currencies from the list.</span>}</p></div></section>
    <div className="row between"><input type="search" aria-label="Search all prices" placeholder="Search all prices" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="row"><label className="row">Sort by <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}><option value="divine">Price</option><option value="change">Rising fastest</option><option value="volume">Most traded</option></select></label>
        <select aria-label="League" disabled={busy} value={league} onChange={async (e) => { setBusy(true); setError(""); try { await call("/api/market", "POST", { league: e.target.value }); router.refresh(); } catch (x) { setError(message(x)); } setBusy(false); }}>{leagues.map((l) => <option key={l}>{l}</option>)}</select>{busy && <span className="soft">Loading…</span>}</div></div>
    {error && <p className="notice error" role="alert">{error}</p>}
    {!q && <div className="chips">{cats.map((c) => <button key={c} className="chip" aria-pressed={cat === c} onClick={() => { setCat(c); setLimit(40); }}>{c}</button>)}</div>}
    <div className="tablewrap"><table><thead><tr><th>Item</th><th className="r">Price</th><th className="r">7 days</th><th>Trend</th></tr></thead><tbody>{rows.slice(0, limit).map((p) => <tr key={p.category + p.name}><td><span className="row" style={{ flexWrap: "nowrap" }}><Icon src={p.image} name={p.name} />{p.name}</span></td><td className="r">{price(p.divine, rates)}</td><td className={`r ${p.change > 0 ? "good" : p.change < 0 ? "bad" : "dim"}`}>{signed(p.change, 0)}</td><td><Spark data={p.spark} label={`${p.name}: ${signed(p.change, 0)} over 7 days`} /></td></tr>)}</tbody></table></div>
    {!rows.length && <p className="soft">Nothing matches.</p>}{rows.length > limit && <div><button className="btn" onClick={() => setLimit(limit + 60)}>Show more</button></div>}</div>;
}
