import { ask } from "@/lib/answers";
import { api, body, str } from "@/lib/api";
import { readSnapshot } from "@/lib/db";
import { price } from "@/lib/format";
import { gearView, runeFilter, runesView, type GearAnswer, type RespecAnswer, type RunesAnswer } from "@/lib/gear";
import { decorateAnswer, itemIcon, nodeIcon } from "@/lib/icons";
import { getMarket } from "@/lib/market";
import { library } from "@/lib/reference";
import { tradeView, type TradeAnswer } from "@/lib/trade";
const CMDS = ["item", "passives", "supports", "weights", "gear", "runes", "trade", "respec"] as const;
const arr = <T,>(v: T[] | undefined): T[] => (Array.isArray(v) ? v : []);
const POINTS = [3, 5, 10, 15];
// Everyone shares one engine, so nobody may fill its queue: one search for points at a time, and a few quick questions.
const busy = new Map<string, number>();
async function queued<T>(user: string, max: number, job: () => Promise<T>): Promise<T> {
  const n = busy.get(user) ?? 0;
  if (n >= max) throw new Error("Still working on your last request. Try again in a moment.");
  busy.set(user, n + 1);
  try { return await job(); } finally { const left = busy.get(user)! - 1; if (left) busy.set(user, left); else busy.delete(user); }
}
export const POST = api(async (req, _ctx, user) => {
  const b = await body(req), id = Number(b.build), cmd = CMDS.find((c) => c === b.cmd);
  if (!cmd) throw new Error("Unknown request");
  if (!readSnapshot(id, user.id)) throw new Error("That build no longer exists");
  const goal = b.goal === "damage" || b.goal === "defence" ? b.goal : "both", slot = str(b.slot).slice(0, 40);
  const want = cmd === "gear" ? { cmd, goal } : cmd === "trade" ? { cmd, goal, slot } : cmd === "runes" ? { cmd } : cmd === "respec" ? { cmd, goal, points: POINTS.find((n) => n === Number(b.points)) ?? 5 }
    : { cmd, slot, raw: str(b.raw).slice(0, 8000), replace: str(b.replace) || undefined, maxDist: Math.max(1, Math.min(Math.round(Number(b.maxDist)) || 5, 8)) };
  const ran = await queued(cmd === "respec" ? `${user.id}:respec` : user.id, cmd === "respec" ? 1 : 6, () => ask<{ error?: string }>(id, want));
  if (ran.error) throw new Error(ran.error);
  if (cmd === "gear") return gearView(ran as unknown as GearAnswer);
  if (cmd === "trade") return tradeView(ran as unknown as TradeAnswer, (await getMarket().catch(() => null))?.league ?? "Standard");
  if (cmd === "runes") {
    const v = runesView(ran as unknown as RunesAnswer), m = await getMarket().catch(() => null), cost = new Map(m?.prices.map((p) => [p.name, price(p.divine, m.perDivine)])), real = runeFilter(library().items, cost.keys());
    return { ...v, slots: v.slots.map((s) => ({ ...s, runes: s.runes.map((r) => ({ ...r, icon: itemIcon(r.name) })), options: s.options.filter((o) => real(o.name)).map((o) => ({ ...o, icon: itemIcon(o.name), price: cost.get(o.name) })) })) };
  }
  if (cmd === "respec") {
    const r = ran as unknown as RespecAnswer, nodes = (l?: RespecAnswer["refund"]) => arr(l).map((n) => ({ ...n, stats: arr(n.stats), icon: nodeIcon(n.icon) }));
    return { ...r, refund: nodes(r.refund), take: nodes(r.take), assumes: arr(r.assumes), kept: { quiet: nodes(r.kept.quiet), waiting: nodes(r.kept.waiting), unread: nodes(r.kept.unread) } };
  }
  return decorateAnswer(cmd, ran);
});
