import { api, body, str } from "@/lib/api";
import { deleteGuide, pickStage, saveGuide } from "@/lib/db";
import { readGuide } from "@/lib/guide";
export const POST = api(async (req, _ctx, user) => {
  const b = await body(req), file = str(b.file).slice(0, 200), data = Buffer.from(str(b.data), "base64");
  if (!data.length) throw new Error("That file is empty.");
  saveGuide(user.id, Number(b.build), readGuide(file, data));
});
export const PATCH = api(async (req, _ctx, user) => { const b = await body(req); pickStage(user.id, Number(b.build), Number(b.stage) || 0); });
export const DELETE = api(async (req, _ctx, user) => { deleteGuide(user.id, Number((await body(req)).build)); });
