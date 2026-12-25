import "server-only";
/** Sites where people share builds, with the address that returns the bare code. The list is the one Path of Building itself uses. */
const SITES: { name: string; match: RegExp; raw: (id: string) => string }[] = [
  { name: "pobb.in", match: /^https:\/\/pobb\.in\/(?:pob\/)?([\w-]+)\/?$/, raw: (id) => `https://pobb.in/pob/${id}` },
  { name: "Maxroll", match: /^https:\/\/maxroll\.gg\/poe2\/pob\/([\w-]+)/, raw: (id) => `https://maxroll.gg/poe2/api/pob/${id}` },
  { name: "pob.codes", match: /^https:\/\/pob\.codes\/b\/([\w-]+)/, raw: (id) => `https://api.pob.codes/${id}/raw` },
  { name: "PoE2DB", match: /^https:\/\/poe2db\.tw\/(?:\w\w\/)?pob\/([\w-]+)/, raw: (id) => `https://poe2db.tw/pob/${id}/raw` },
  { name: "Pastebin", match: /^https:\/\/pastebin\.com\/(?:raw\/)?(\w+)$/, raw: (id) => `https://pastebin.com/raw/${id}` },
];
/** Turns what someone pasted into a code: a code stays as it is, a share link is opened. */
export async function readPaste(input: string): Promise<{ code: string; source: string }> {
  const text = input.trim();
  if (!/^https?:\/\//i.test(text)) return { code: text, source: "" };
  if (/poe\.ninja/i.test(text)) throw new Error("poe.ninja keeps its pages closed to other apps. Open the page, use its Path of Building button to copy the code, and paste that.");
  const url = text.replace(/^http:/i, "https:").replace(/[?#].*$/, ""), site = SITES.find((s) => s.match.test(url));
  if (!site) throw new Error(`I can open links from ${SITES.map((s) => s.name).join(", ")}. For anything else, copy the Path of Building code itself.`);
  const r = await fetch(site.raw(site.match.exec(url)![1]), { headers: { "User-Agent": "poe-central-local/0.1 (personal hobby app)" }, signal: AbortSignal.timeout(15000) }).catch(() => null);
  if (!r?.ok) throw new Error(r?.status === 404 ? `${site.name} has no build at that link.` : `${site.name} did not answer. Copy the code there and paste it instead.`);
  const code = (await r.text()).trim();
  if (code.length > 5_000_000) throw new Error("That is too large to be a build");
  return { code, source: url };
}
