import { api, body, str } from "@/lib/api";
import { getMarket } from "@/lib/market";
export const POST = api(async (req) => { const b = await body(req); const m = await getMarket({ league: str(b.league) || undefined, force: true }); return { fetchedAt: m?.fetchedAt }; });
