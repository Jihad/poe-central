import "server-only";
import { getKv, setKv } from "./db";
import type { Market, Price } from "./types";

// Only poe.ninja's documented economy endpoints. Its character and build endpoints are off limits to other apps.
const API = "https://poe.ninja/poe2/api/economy";
const TYPES: [string, string][] = [["Currency", "Currency"], ["Ritual", "Omens"], ["Essences", "Essences"], ["Breach", "Catalysts"], ["Delirium", "Liquid Emotions"],
  ["Abyss", "Abyssal bones"], ["Verisium", "Verisium"], ["Forgemarks", "Forgemarks"], ["Runes", "Runes"], ["SoulCores", "Soul cores"], ["Idols", "Idols"],
  ["Expedition", "Expedition"], ["Fragments", "Fragments"], ["UncutGems", "Uncut gems"], ["LineageSupportGems", "Lineage supports"]];
const HOUR = 3600_000;
type Raw = { core: { rates: Record<string, number>; primary: string }; lines: { id: string; primaryValue: number; volumePrimaryValue?: number; sparkline?: { totalChange?: number; data?: (number | null)[] } }[]; items: { id: string; name: string; image: string; detailsId: string }[] };

async function get<T>(url: string): Promise<T> {
  const r = await fetch(url, { headers: { "User-Agent": "poe-central-local/0.1 (personal hobby app)" }, signal: AbortSignal.timeout(15000), cache: "no-store" });
  if (!r.ok) throw new Error(`poe.ninja answered ${r.status}`);
  return (await r.json()) as T;
}

const g = globalThis as unknown as { __market?: Map<string, Promise<Market>> };
async function download(wanted?: string): Promise<Market> {
  const leagues = (await get<{ id: string }[]>(`${API}/leagues`)).map((l) => l.id);
  const league = wanted && leagues.includes(wanted) ? wanted : leagues[0];
  const old = getKv<Market>(`market:${league}`)?.value;
  const prices: Price[] = [], failed: string[] = [];
  let perDivine = old?.perDivine ?? { exalted: 0, chaos: 0 };
  for (const [type, category] of TYPES) {
    try {
      const d = await get<Raw>(`${API}/exchange/current/overview?league=${encodeURIComponent(league)}&type=${type}`);
      // "rates" says how much of each currency one unit of the primary currency buys.
      const inDivine = d.core.primary === "divine" ? 1 : d.core.rates.divine ?? 0;
      if (!inDivine) throw new Error("no Divine rate");
      if (type === "Currency") perDivine = d.core.primary === "divine" ? { exalted: d.core.rates.exalted ?? 0, chaos: d.core.rates.chaos ?? 0 }
        : { exalted: (d.core.rates.exalted ?? 1) / (d.core.rates.divine || 1), chaos: (d.core.rates.chaos ?? 1) / (d.core.rates.divine || 1) };
      const items = new Map(d.items.map((i) => [i.id, i]));
      for (const l of d.lines) {
        const i = items.get(l.id);
        if (!i || !(l.primaryValue > 0)) continue;
        const divine = l.primaryValue * inDivine;
        prices.push({ name: i.name, category, image: i.image, divine, exalted: divine * perDivine.exalted, volume: (l.volumePrimaryValue ?? 0) * inDivine,
          change: l.sparkline?.totalChange ?? 0, spark: (l.sparkline?.data ?? []).filter((x): x is number => x !== null), url: `https://poe.ninja/poe2/economy` });
      }
    } catch {
      failed.push(category);
      prices.push(...(old?.prices.filter((p) => p.category === category) ?? []));
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  if (failed.length === TYPES.length) throw new Error("poe.ninja could not be reached");
  const m: Market = { league, leagues, fetchedAt: new Date().toISOString(), perDivine, prices, failed };
  setKv(`market:${league}`, m); setKv("market:league", league);
  return m;
}

/** Cached prices, refreshed when older than an hour (poe.ninja updates PoE2 roughly hourly). */
export async function getMarket(opts: { league?: string; force?: boolean } = {}): Promise<Market | null> {
  const league = opts.league ?? getKv<string>("market:league")?.value;
  const cached = league ? getKv<Market>(`market:${league}`)?.value ?? null : null;
  const age = cached ? Date.now() - Date.parse(cached.fetchedAt) : Infinity;
  // Even a manual refresh waits five minutes, as poe.ninja asks.
  if (cached && age < (opts.force ? 300_000 : HOUR)) { if (opts.league) setKv("market:league", league!); return cached; }
  const jobs = (g.__market ??= new Map()), name = league ?? "";
  let job = jobs.get(name);
  if (!job) { job = download(league).finally(() => jobs.delete(name)); jobs.set(name, job); }
  if (cached && !opts.force) { job.catch(() => {}); return cached; }
  try { return await job; } catch (e) { if (cached) return cached; if (opts.force) throw e; return null; }
}
