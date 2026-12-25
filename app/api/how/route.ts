import { api, body, str } from "@/lib/api";
import { open } from "@/lib/current";
import { numberPart, textPart } from "@/lib/howview";
/** `part` is "text" for what the game's own wording says, or "numbers" for what the engine measures. */
export const POST = api(async (req, _ctx, user) => {
  const b = await body(req), snap = await open(Number(b.build), user.id);
  if (!snap) throw new Error("That build no longer exists");
  return b.part === "numbers" ? numberPart(snap, str(b.of)) : textPart(snap, str(b.of));
});
