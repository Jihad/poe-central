import { api, body, str } from "@/lib/api";
import { changeBuild, deleteBuild, syncBuild, useBuild as setActive } from "@/lib/db";
import { readPaste } from "@/lib/links";
type Ctx = { params: Promise<{ id: string }> };
/** Sync with a fresh code. */
export const POST = api<Ctx>(async (req, { params }, user) => {
  const { code, source } = await readPaste(str((await body(req)).code));
  return syncBuild(user.id, Number((await params).id), code, source);
});
export const PATCH = api<Ctx>(async (req, { params }, user) => {
  const b = await body(req), id = Number((await params).id);
  if (b.use) setActive(user.id, id, Number(b.version) || undefined);
  if (b.name !== undefined || typeof b.mine === "boolean") changeBuild(user.id, id, { name: str(b.name) || undefined, mine: typeof b.mine === "boolean" ? b.mine : undefined });
});
export const DELETE = api<Ctx>(async (_req, { params }, user) => deleteBuild(user.id, Number((await params).id)));
