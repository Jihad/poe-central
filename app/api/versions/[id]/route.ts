import { api, body } from "@/lib/api";
import { deleteVersion, getSnapshot, reconfigure } from "@/lib/db";
type Ctx = { params: Promise<{ id: string }> };
/** What the numbers of one version are for: enemy, main skill, resistance penalty. */
export const PATCH = api<Ctx>(async (req, { params }, user) => {
  const b = await body(req), id = Number((await params).id);
  if (!getSnapshot(id, user.id)) throw new Error("That build no longer exists");
  await reconfigure(id, {
    enemy: ["None", "Boss", "Pinnacle", "Uber"].find((e) => e === b.enemy), mainGroup: typeof b.mainGroup === "number" ? b.mainGroup : undefined, resistancePenalty: typeof b.resistancePenalty === "number" ? b.resistancePenalty : undefined,
  });
});
export const DELETE = api<Ctx>(async (_req, { params }, user) => deleteVersion(user.id, Number((await params).id)));
