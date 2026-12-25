/** Set in the container image: the app is on the internet, so nobody can register without the invite code. */
export const ONLINE = process.env.POE_CENTRAL_ONLINE === "1";
/** Public addresses, comma separated, with or without https:// and a port. Coolify fills these in from the domain that is set there. */
const PUBLIC = [process.env.POE_CENTRAL_URL, process.env.COOLIFY_URL, process.env.COOLIFY_FQDN].flatMap((v) => (v ?? "").split(",")).map((v) => v.trim()).filter(Boolean)
  .flatMap((v) => { try { const u = new URL(v.includes("://") ? v : `https://${v}`); return [u.host, u.hostname]; } catch { return []; } });
/** Addresses this app answers on. */
export const HOSTS = [...new Set(["localhost", "localhost:*", "127.0.0.1", "127.0.0.1:*", ...PUBLIC])];
export const allowed = (host: string) => HOSTS.some((h) => (h.endsWith(":*") ? host.startsWith(h.slice(0, -1)) && /^\d+$/.test(host.slice(h.length - 1)) : h === host));
