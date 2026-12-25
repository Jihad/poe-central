import { api, body, str } from "@/lib/api";
import { db } from "@/lib/db";
export const POST = api(async (req, _ctx, user) => {
  const b = await body(req), title = str(b.title).trim().slice(0, 200);
  if (!title) throw new Error("Write what you want to do first");
  if (!db().prepare("SELECT 1 FROM plan WHERE title = ? AND done = 0 AND user_id = ?").get(title, user.id)) db().prepare("INSERT INTO plan (title, note, created_at, user_id) VALUES (?, ?, ?, ?)").run(title, str(b.note).slice(0, 1000), new Date().toISOString(), user.id);
});
export const PATCH = api(async (req, _ctx, user) => { const b = await body(req); db().prepare("UPDATE plan SET done = ? WHERE id = ? AND user_id = ?").run(b.done ? 1 : 0, Number(b.id), user.id); });
export const DELETE = api(async (req, _ctx, user) => { const b = await body(req); db().prepare("DELETE FROM plan WHERE id = ? AND user_id = ?").run(Number(b.id), user.id); });
