// Sets a new password for someone who forgot theirs: node --experimental-strip-types scripts/reset-password.ts <username>
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { DatabaseSync } from "node:sqlite";
import { hashPassword } from "better-auth/crypto";
const db = new DatabaseSync(path.join(process.env.POE_CENTRAL_SAVED ?? path.join(process.env.POE_CENTRAL_ROOT ?? path.join(import.meta.dirname, ".."), "data"), "central.db"));
const user = db.prepare("SELECT id, name FROM user WHERE username = ?").get((process.argv[2] ?? "").toLowerCase()) as { id: string; name: string } | undefined;
if (!user) { console.error("No such username."); process.exit(1); }
const ask = createInterface({ input: process.stdin, output: process.stdout }), password = await ask.question(`New password for ${user.name}: `);
ask.close();
if (password.length < 6) { console.error("At least 6 characters, please."); process.exit(1); }
db.prepare("UPDATE account SET password = ? WHERE userId = ? AND providerId = 'credential'").run(await hashPassword(password), user.id);
db.prepare("DELETE FROM session WHERE userId = ?").run(user.id);
console.log("Done. Sign in with the new password.");
