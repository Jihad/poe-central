import "server-only";
import { me, type User } from "./auth";
import { allowed } from "./hosts";
import { track } from "./progress";
/** Wraps a route: known addresses and signed-in people only, and errors become a readable message. */
export function api<C>(fn: (req: Request, ctx: C, user: User) => Promise<unknown>) {
  return async (req: Request, ctx: C) => {
    const host = req.headers.get("host") ?? "", origin = req.headers.get("origin");
    // Other websites open in the same browser must not be able to reach this server.
    if (!allowed(host) || (origin && new URL(origin).host !== host)) return Response.json({ error: "This address is not allowed" }, { status: 403 });
    try {
      const user = await me();
      if (!user) return Response.json({ error: "Please sign in again" }, { status: 401 });
      const r = await track(req.headers.get("x-job"), user.id, () => fn(req, ctx, user));
      return r instanceof Response ? r : Response.json(r ?? { ok: true });
    } catch (e) { return Response.json({ error: e instanceof Error ? e.message : "Something went wrong" }, { status: 400 }); }
  };
}
export const body = async (req: Request) => {
  if (Number(req.headers.get("content-length")) > 5_500_000) throw new Error("That is too large");
  const text = await req.text();
  if (text.length > 5_000_000) throw new Error("That is too large");
  return JSON.parse(text) as Record<string, unknown>;
};
export const str = (v: unknown) => (typeof v === "string" ? v : "");
