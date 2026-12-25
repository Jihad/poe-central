import { api, body, str } from "@/lib/api";
import { addBuild, useBuild as setActive } from "@/lib/db";
import { readPaste } from "@/lib/links";
/** Adds a character from a code or a share link. */
export const POST = api(async (req, _ctx, user) => {
  const b = await body(req), { code, source } = await readPaste(str(b.code)), mine = b.mine !== false;
  const added = await addBuild(user.id, code, { name: str(b.name), mine, source });
  if (mine) setActive(user.id, added.build);
  return added;
});
