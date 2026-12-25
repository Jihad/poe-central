import { createHash } from "node:crypto";
import { api, body, str } from "@/lib/api";
import { getSnapshot, getXml } from "@/lib/db";
import { run } from "@/lib/engine";
import { decorateAnswer } from "@/lib/icons";
export const POST = api(async (req, _ctx, user) => {
  const b = await body(req);
  const cmd = ["item", "passives", "supports", "weights"].find((c) => c === b.cmd);
  if (!cmd) throw new Error("Unknown request");
  const xml = getSnapshot(Number(b.build), user.id) && getXml(Number(b.build));
  if (!xml) throw new Error("That build no longer exists");
  const r = await run<{ error?: string }>(createHash("sha1").update(xml).digest("hex"), xml, { cmd, slot: str(b.slot), raw: str(b.raw).slice(0, 8000), replace: str(b.replace) || undefined, maxDist: Math.min(Number(b.maxDist) || 5, 8) });
  if (r.error) throw new Error(r.error);
  return decorateAnswer(cmd, r);
});
