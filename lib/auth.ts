import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { getMigrations } from "better-auth/db/migration";
import { username } from "better-auth/plugins";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { claim, db, getKv, setKv } from "./db";
import { allowed, HOSTS, ONLINE } from "./hosts";
import { SAVED } from "./paths";

/** Node before 22.16 cannot say which columns a statement returns. The login library only asks whether there are any. */
function withColumns(d: DatabaseSync): DatabaseSync {
  const prepare = d.prepare.bind(d);
  d.prepare = (sql: string) => {
    const s = prepare(sql) as Omit<ReturnType<typeof prepare>, "columns"> & { columns?: () => unknown[] };
    s.columns ??= () => (/^\s*(?:select|with|pragma)\b|\breturning\b/i.test(sql) ? [{}] : []);
    return s as ReturnType<typeof prepare>;
  };
  return d;
}
/** Signs the login cookies. Made once and kept in the database, so there is nothing to configure. */
function secret(): string {
  if (!getKv("auth-secret")) setKv("auth-secret", randomBytes(32).toString("hex"));
  return getKv<string>("auth-secret")!.value;
}
const INVITE = process.env.POE_CENTRAL_INVITE?.trim() ?? "";
/** Registering takes the invite code when there is one. Online there must be one, so a forgotten setting never opens the door. */
export const inviteOnly = ONLINE || !!INVITE;
const digest = (v: string) => createHash("sha256").update(v).digest();
const invite = createAuthMiddleware(async (ctx) => {
  if (!inviteOnly || !ctx.path.startsWith("/sign-up")) return;
  if (!INVITE) throw new APIError("FORBIDDEN", { message: "Registration is closed: no invite code is set on the server" });
  let given = ""; try { given = decodeURIComponent(ctx.headers?.get("x-invite") ?? "").trim(); } catch { /* not a code */ }
  if (!timingSafeEqual(digest(given), digest(INVITE))) throw new APIError("FORBIDDEN", { message: "That invite code is not right" });
});
async function create() {
  db(); // makes the file and the app's own tables first
  // Its own connection, so its transactions never mix with the app's writes.
  const own = withColumns(new DatabaseSync(path.join(/*turbopackIgnore: true*/ SAVED, "central.db")));
  own.exec("PRAGMA busy_timeout = 4000");
  const auth = betterAuth({
    database: own, secret: secret(), telemetry: { enabled: false },
    baseURL: { allowedHosts: HOSTS, protocol: ONLINE ? "auto" : "http" },
    // The proxy in front says whether the visitor came over https, and from where.
    advanced: { trustedProxyHeaders: ONLINE },
    hooks: { before: invite },
    emailAndPassword: { enabled: true, minPasswordLength: 6 },
    session: { expiresIn: 60 * 60 * 24 * 90 },
    plugins: [username()],
  });
  await (await getMigrations(auth.options)).runMigrations();
  return auth;
}
const g = globalThis as unknown as { __auth?: ReturnType<typeof create> };
export const auth = () => (g.__auth ??= create().catch((e) => { g.__auth = undefined; throw e; }));

export type User = { id: string; name: string };
/** Who is signed in, checked against the database once per request. */
export const me = cache(async (): Promise<User | null> => {
  const h = await headers();
  if (!allowed(h.get("host") ?? "")) return null;
  const s = await (await auth()).api.getSession({ headers: h });
  if (!s) return null;
  claim();
  return { id: s.user.id, name: s.user.name };
});
/** For pages: sends people who are not signed in to the login page. */
export async function signedIn(): Promise<User> { return (await me()) ?? redirect("/login"); }
