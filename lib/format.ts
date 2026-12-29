export const whole = (n: number | undefined) => Math.round(n ?? 0).toLocaleString("en-US");
export const short = (n: number | undefined) => { const v = n ?? 0; return v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e4 ? `${(v / 1e3).toFixed(1)}k` : whole(v); };
export const signed = (n: number, digits = 1) => `${n > 0 ? "+" : n < 0 ? "\u2212" : ""}${Math.abs(n).toFixed(digits)}%`;
export const pct = (after = 0, before = 0) => (before ? (after / before - 1) * 100 : after ? 100 : 0);
export function price(divine: number, perDivine: { exalted: number }) {
  if (divine >= 0.5) return `${divine >= 100 ? whole(divine) : +divine.toFixed(1)} div`;
  const ex = divine * perDivine.exalted;
  return ex >= 10 ? `${whole(ex)} ex` : ex >= 0.1 ? `${+ex.toFixed(1)} ex` : "under 0.1 ex";
}
export const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};
export const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
/** Tells the versions of one build apart. */
export const versionLabel = (level: number, at: string) => `Level ${level}, ${new Date(at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`;
