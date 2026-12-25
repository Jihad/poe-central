// Builds a link to a weighted search on the official trade site. Nothing is ever requested from it: only the player's own browser opens it.
import { gzipSync } from "node:zlib";

/** The trade site moved during the 1.0 launch. If its links change again, this is the only place to edit. */
const SITE = "https://pathofexile2.com/trade/search/poe2";
export type TradeAnswer = { category: string; min: number; level: number; mods: { id: string; text?: string; weight: number; gain?: number }[] };
export type TradeView = { url: string; league: string; mods: string[] };

export function tradeQuery(a: TradeAnswer) {
  // The site refuses searches that are too complex, so only the modifiers that matter most are weighed.
  const mods = [...a.mods].sort((x, y) => (y.gain ?? 0) - (x.gain ?? 0)).slice(0, 25);
  return { status: { option: "securable" }, stats: [{ type: "weight", value: { min: a.min }, filters: mods.map((m) => ({ id: m.id, value: { weight: Math.round(m.weight * 100) / 100 } })) }],
    filters: { type_filters: { filters: { category: { option: a.category }, rarity: { option: "nonunique" } } }, req_filters: { filters: { lvl: { max: a.level } } } } };
}
export function tradeView(a: TradeAnswer, league: string): TradeView {
  const seen = new Set<string>(), mods: string[] = [];
  for (const m of [...a.mods].sort((x, y) => (y.gain ?? 0) - (x.gain ?? 0))) { const t = (m.text ?? "").replace(/\s+/g, " ").trim(); if (t && !seen.has(t)) { seen.add(t); mods.push(t); } }
  return { url: `${SITE}/${encodeURIComponent(league)}/${gzipSync(JSON.stringify(tradeQuery(a))).toString("base64url")}`, league, mods: mods.slice(0, 4) };
}
