import "server-only";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { decodeBuild, loadBuild, type LoadOptions } from "./engine";
import { suggestStage, type Guide } from "./guide";
import { DATA, SAVED } from "./paths";
import { versionLabel } from "./format";
import type { Build, Choice, Friend, PlanItem, Snapshot, SnapshotMeta, Summary } from "./types";

const g = globalThis as unknown as { __db?: DatabaseSync };
export function db(): DatabaseSync {
  if (g.__db) return g.__db;
  mkdirSync(SAVED, { recursive: true });
  const d = new DatabaseSync(path.join(/*turbopackIgnore: true*/ SAVED, "central.db"));
  d.exec(`PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS snapshots (id INTEGER PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL, demo INTEGER NOT NULL DEFAULT 0, xml TEXT NOT NULL, summary TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS plan (id INTEGER PRIMARY KEY, title TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', done INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);`);
  migrate(d);
  return (g.__db = d);
}
/** Builds are characters; each has one or more saved versions in `snapshots`. Databases from before accounts get a build around every import. */
function migrate(d: DatabaseSync) {
  d.exec(`PRAGMA busy_timeout = 4000;
    CREATE TABLE IF NOT EXISTS builds (id INTEGER PRIMARY KEY, user_id TEXT, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'mine', source TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, synced_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS guides (build_id INTEGER PRIMARY KEY, name TEXT NOT NULL, data TEXT NOT NULL, stage INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS user_state (user_id TEXT PRIMARY KEY, build_id INTEGER);`);
  const has = (t: string, c: string) => (d.prepare(`PRAGMA table_info(${t})`).all() as { name: string }[]).some((x) => x.name === c);
  if (!has("user_state", "version_id")) d.exec("ALTER TABLE user_state ADD COLUMN version_id INTEGER");
  if (!has("plan", "user_id")) d.exec("ALTER TABLE plan ADD COLUMN user_id TEXT");
  if (!has("snapshots", "build_id")) d.exec(`BEGIN;
    ALTER TABLE snapshots ADD COLUMN build_id INTEGER;
    INSERT INTO builds (id, name, created_at, synced_at) SELECT id, name, created_at, created_at FROM snapshots WHERE demo = 0;
    UPDATE snapshots SET build_id = id WHERE demo = 0;
    COMMIT;`);
}
/** Whatever was saved before accounts existed belongs to the first account. */
export function claim() {
  if (!unclaimed()) return;
  const first = "(SELECT id FROM user ORDER BY createdAt LIMIT 1)";
  db().exec(`UPDATE builds SET user_id = ${first} WHERE user_id IS NULL; UPDATE plan SET user_id = ${first} WHERE user_id IS NULL;`);
}
/** Is there something from before accounts that the next account would take over? */
export const unclaimed = () => !!db().prepare("SELECT 1 FROM builds WHERE user_id IS NULL UNION SELECT 1 FROM plan WHERE user_id IS NULL").get();
export const accounts = () => (db().prepare("SELECT count(*) AS n FROM user").get() as { n: number }).n;

export function getKv<T>(key: string): { value: T; updatedAt: string } | null {
  const r = db().prepare("SELECT value, updated_at FROM kv WHERE key = ?").get(key) as { value: string; updated_at: string } | undefined;
  return r ? { value: JSON.parse(r.value) as T, updatedAt: r.updated_at } : null;
}
export function setKv(key: string, value: unknown) {
  db().prepare("INSERT INTO kv VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at").run(key, JSON.stringify(value), new Date().toISOString());
}

type Row = { id: number; build_id: number | null; name: string; created_at: string; demo: number; xml: string; summary: string };
const COLUMNS = "s.id, s.build_id, COALESCE(b.name, s.name) AS name, s.created_at, s.demo, s.summary", FROM = "FROM snapshots s LEFT JOIN builds b ON b.id = s.build_id";
type BuildRow = { id: number; name: string; kind: string; source: string; synced_at: string };

function meta(r: Row): SnapshotMeta {
  const s = JSON.parse(r.summary) as Summary;
  return { id: r.id, build: r.build_id ?? 0, name: r.name, createdAt: r.created_at, demo: !!r.demo, level: s.level, class: s.class, ascendancy: s.ascendancy === "None" ? s.class : s.ascendancy, skill: s.skills.find((k) => k.index === s.mainGroup)?.name ?? "", damage: s.stats.Damage, ehp: s.stats.TotalEHP };
}
/** Everything one person has saved, their own characters first, each with its versions newest first. */
export function listBuilds(user: string, viewer = user): Build[] {
  const rows = (db().prepare(`SELECT ${COLUMNS} ${FROM} WHERE b.user_id = ? ORDER BY s.id DESC`).all(user) as unknown as Row[]).map(meta), active = activeBuild(viewer);
  return (db().prepare("SELECT * FROM builds WHERE user_id = ? ORDER BY kind = 'other', id DESC").all(user) as unknown as BuildRow[])
    .map((r) => ({ id: r.id, name: r.name, mine: r.kind !== "other", source: r.source, syncedAt: r.synced_at, active: r.id === active, versions: rows.filter((v) => v.build === r.id) }))
    .filter((r) => r.versions.length);
}
/** The build every page is about: the chosen one, whoever it belongs to, or the newest of their own. */
function activeBuild(user: string): number | undefined {
  const chosen = db().prepare("SELECT build_id AS id FROM user_state WHERE user_id = ? AND build_id IN (SELECT build_id FROM snapshots)").get(user) as { id: number } | undefined;
  return (chosen ?? (db().prepare("SELECT id FROM builds WHERE user_id = ? AND id IN (SELECT build_id FROM snapshots) ORDER BY kind = 'other', id DESC LIMIT 1").get(user) as { id: number } | undefined))?.id;
}
/** The chosen version of the active build or else its newest, or the sample when there is no build. */
export function currentId(user: string): number | null {
  const build = activeBuild(user);
  return ((build ? db().prepare("SELECT id FROM snapshots WHERE build_id = ? ORDER BY id = (SELECT version_id FROM user_state WHERE user_id = ?) DESC, id DESC LIMIT 1").get(build, user)
    : db().prepare("SELECT id FROM snapshots WHERE demo = 1 ORDER BY id DESC LIMIT 1").get()) as { id: number } | undefined)?.id ?? null;
}
export function getSnapshot(id: number, user: string): Snapshot | null {
  const r = db().prepare(`SELECT ${COLUMNS} ${FROM} WHERE s.id = ? AND (b.user_id = ? OR s.demo = 1)`).get(id, user) as unknown as Row | undefined;
  return r ? { id: r.id, build: r.build_id ?? 0, name: r.name, createdAt: r.created_at, demo: !!r.demo, summary: JSON.parse(r.summary) as Summary } : null;
}
/** For looking only: everyone here may open everyone's builds. Anything that changes a build uses getSnapshot or owned. */
export function readSnapshot(id: number, user: string): Snapshot | null {
  const r = db().prepare("SELECT b.user_id AS id, u.name FROM snapshots s JOIN builds b ON b.id = s.build_id JOIN user u ON u.id = b.user_id WHERE s.id = ?").get(id) as { id: string; name: string } | undefined;
  if (!r || r.id === user) return getSnapshot(id, user);
  const theirs = getSnapshot(id, r.id);
  return theirs && { ...theirs, owner: r.name };
}
/** Everyone else's builds. */
export const listFriends = (user: string): Friend[] =>
  (db().prepare("SELECT id, name FROM user WHERE id <> ? ORDER BY name COLLATE NOCASE").all(user) as { id: string; name: string }[]).map((u) => ({ name: u.name, builds: listBuilds(u.id, user) }));
/** Every build with every version, newest first: your own, then each friend's. */
export function listChoices(user: string): Choice[] {
  const rows = db().prepare(`SELECT b.id, b.name, b.kind, b.user_id AS who, u.name AS owner, s.id AS version, s.created_at AS at, json_extract(s.summary, '$.level') AS level
    FROM builds b JOIN user u ON u.id = b.user_id JOIN snapshots s ON s.build_id = b.id ORDER BY b.user_id <> ?, u.name COLLATE NOCASE, b.kind = 'other', b.id DESC, s.id DESC`).all(user) as unknown as { id: number; name: string; kind: string; who: string; owner: string; version: number; at: string; level: number }[], out = new Map<number, Choice>();
  for (const r of rows) {
    const own = r.who === user, others = r.kind === "other";
    if (!out.has(r.id)) out.set(r.id, { id: r.id, name: r.name, owner: own ? undefined : r.owner, group: own ? (others ? "Other people's" : "Mine") : others ? `${r.owner}, other people's` : r.owner, versions: [] });
    out.get(r.id)!.versions.push({ id: r.version, label: versionLabel(r.level, r.at) });
  }
  return [...out.values()];
}
/** Not checked against the user: callers first open the build with readSnapshot or getSnapshot. */
export function getXml(id: number): string | null {
  return (db().prepare("SELECT xml FROM snapshots WHERE id = ?").get(id) as { xml: string } | undefined)?.xml ?? null;
}
function owned(user: string, build: number): BuildRow {
  const r = db().prepare("SELECT * FROM builds WHERE id = ? AND user_id = ?").get(build, user) as unknown as BuildRow | undefined;
  if (!r) throw new Error("That build no longer exists");
  return r;
}
const now = () => new Date().toISOString();
const insert = (build: number | null, name: string, demo: boolean, xml: string, summary: object) =>
  Number(db().prepare("INSERT INTO snapshots (build_id, name, created_at, demo, xml, summary) VALUES (?, ?, ?, ?, ?, ?)").run(build, name, now(), demo ? 1 : 0, xml, JSON.stringify(summary)).lastInsertRowid);

/** A new character. It is measured against the same enemy as the active build, so the two can be compared. */
export async function addBuild(user: string, code: string, o: { name: string; mine: boolean; source: string }): Promise<{ id: number; build: number }> {
  const like = readSnapshot(currentId(user) ?? 0, user), { xml, ...summary } = await loadBuild(decodeBuild(code), like && !like.demo ? { enemy: like.summary.enemy } : {});
  const name = o.name.trim().slice(0, 80) || `${summary.ascendancy === "None" ? summary.class : summary.ascendancy}, level ${summary.level}`;
  const build = Number(db().prepare("INSERT INTO builds (user_id, name, kind, source, created_at, synced_at) VALUES (?, ?, ?, ?, ?, ?)").run(user, name, o.mine ? "mine" : "other", o.source, now(), now()).lastInsertRowid);
  return { id: insert(build, name, false, xml, summary), build };
}
/** What the character is, without the numbers that follow from it. */
const shape = (s: Summary) => JSON.stringify([s.level, s.class, s.ascendancy, s.items.map((i) => [i.slot, i.raw]), s.skills.map((k) => [k.enabled, k.slot, k.gems.map((x) => [x.name, x.level, x.quality, x.enabled])]), [...s.notables, ...s.keystones, ...(s.small ?? [])].map((n) => [n.id, n.count])]);
/** Syncs a character with a fresh code: a new version when something changed, otherwise only the time. Keeps the enemy, penalty and main skill that were chosen here. */
export async function syncBuild(user: string, build: number, code: string, source: string): Promise<{ changed: boolean; id: number }> {
  const b = owned(user, build), last = getSnapshot((db().prepare("SELECT max(id) AS id FROM snapshots WHERE build_id = ?").get(build) as { id: number }).id, user)!.summary, lastId = (db().prepare("SELECT max(id) AS id FROM snapshots WHERE build_id = ?").get(build) as { id: number }).id;
  const opts: LoadOptions = { enemy: last.enemy, resistancePenalty: last.resistancePenalty }, text = decodeBuild(code);
  let fresh = await loadBuild(text, opts);
  if (fresh.class !== last.class) throw new Error(`That code is a ${fresh.class}, but ${b.name} is a ${last.class}. Add it as a new build instead.`);
  const main = last.skills.find((k) => k.index === last.mainGroup)?.name, same = fresh.skills.find((k) => k.name === main);
  if (same && same.index !== fresh.mainGroup) fresh = await loadBuild(text, { ...opts, mainGroup: same.index });
  const { xml, ...summary } = fresh, changed = shape(summary) !== shape(last);
  db().prepare("UPDATE builds SET synced_at = ?, source = ? WHERE id = ?").run(now(), source || b.source, build);
  return { changed, id: changed ? insert(build, b.name, false, xml, summary) : lastId };
}
export function changeBuild(user: string, build: number, o: { name?: string; mine?: boolean }) {
  const b = owned(user, build);
  db().prepare("UPDATE builds SET name = ?, kind = ? WHERE id = ?").run(o.name?.trim().slice(0, 80) || b.name, o.mine === undefined ? b.kind : o.mine ? "mine" : "other", build);
}
/** Any build here can be opened. Choosing the newest version means following the build, so a later sync shows at once. */
export function useBuild(user: string, build: number, version?: number) {
  const newest = (db().prepare("SELECT max(id) AS id FROM snapshots WHERE build_id = ?").get(build) as { id: number | null }).id;
  if (!newest) throw new Error("That build no longer exists");
  if (version && !db().prepare("SELECT 1 FROM snapshots WHERE id = ? AND build_id = ?").get(version, build)) throw new Error("That version no longer exists");
  db().prepare("INSERT INTO user_state (user_id, build_id, version_id) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET build_id = excluded.build_id, version_id = excluded.version_id").run(user, build, version && version !== newest ? version : null);
}
export function deleteBuild(user: string, build: number) {
  owned(user, build);
  db().prepare("DELETE FROM guides WHERE build_id = ?").run(build); db().prepare("DELETE FROM snapshots WHERE build_id = ?").run(build); db().prepare("DELETE FROM builds WHERE id = ?").run(build);
}
export function deleteVersion(user: string, id: number) {
  const s = getSnapshot(id, user);
  if (!s || s.demo) throw new Error("That version no longer exists");
  if ((db().prepare("SELECT count(*) AS n FROM snapshots WHERE build_id = ?").get(s.build) as { n: number }).n < 2) throw new Error("This is the only version. Delete the build instead.");
  db().prepare("DELETE FROM snapshots WHERE id = ?").run(id);
}
export async function reconfigure(id: number, opts: LoadOptions): Promise<void> {
  const old = getXml(id);
  if (!old) throw new Error("That build no longer exists");
  const { xml, ...summary } = await loadBuild(old, opts);
  db().prepare("UPDATE snapshots SET xml = ?, summary = ? WHERE id = ?").run(xml, JSON.stringify(summary), id);
}
/** Builds saved by an older version of the app lack newer details, so read them again once. Their numbers' settings stay as they were. */
export async function upgradeSnapshot(id: number): Promise<void> {
  const xml = getXml(id);
  if (!xml) return;
  const { xml: _, ...summary } = await loadBuild(xml);
  db().prepare("UPDATE snapshots SET summary = ? WHERE id = ?").run(JSON.stringify(summary), id);
}
const gd = globalThis as unknown as { __demo?: Promise<void> };
/** First run: load the sample build so every page has something to show. */
export function ensureDemo(): Promise<void> {
  return (gd.__demo ??= (async () => {
    if (db().prepare("SELECT 1 FROM snapshots WHERE demo = 1").get()) return;
    const { xml, ...summary } = await loadBuild(decodeBuild(readFileSync(path.join(/*turbopackIgnore: true*/ DATA, "demo.xml"), "utf8")));
    insert(null, "Sample Infiltrator", true, xml, summary);
  })().catch((e) => { gd.__demo = undefined; throw e; }));
}

/** The guide a build follows. Like the build, everyone here can look at it. */
export function getGuide(build: number): { guide: Guide; stage: number; addedAt: string } | null {
  const r = db().prepare("SELECT data, stage, created_at FROM guides WHERE build_id = ?").get(build) as { data: string; stage: number; created_at: string } | undefined;
  if (!r) return null;
  const guide = JSON.parse(r.data) as Guide;
  return { guide, stage: Math.min(r.stage, guide.stages.length - 1), addedAt: r.created_at };
}
export function saveGuide(user: string, build: number, guide: Guide) {
  if (!build) throw new Error("Add your own build first. The sample build cannot follow a guide.");
  owned(user, build);
  const { level } = db().prepare("SELECT json_extract(summary, '$.level') AS level FROM snapshots WHERE build_id = ? ORDER BY id DESC LIMIT 1").get(build) as { level: number };
  db().prepare("INSERT INTO guides VALUES (?, ?, ?, ?, ?) ON CONFLICT(build_id) DO UPDATE SET name = excluded.name, data = excluded.data, stage = excluded.stage, created_at = excluded.created_at").run(build, guide.name, JSON.stringify(guide), suggestStage(guide, level), now());
}
export function pickStage(user: string, build: number, stage: number) { owned(user, build); db().prepare("UPDATE guides SET stage = ? WHERE build_id = ?").run(Math.max(0, Math.floor(stage)), build); }
export function deleteGuide(user: string, build: number) { owned(user, build); db().prepare("DELETE FROM guides WHERE build_id = ?").run(build); }

export function listPlan(user: string): PlanItem[] {
  return (db().prepare("SELECT * FROM plan WHERE user_id = ? ORDER BY done, id DESC").all(user) as unknown as { id: number; title: string; note: string; done: number; created_at: string }[])
    .map((r) => ({ id: r.id, title: r.title, note: r.note, done: !!r.done, createdAt: r.created_at }));
}
