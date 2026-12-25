// Item facts (what it does, where it drops) from the community wiki's public query API.
import { classify, clean, type LibraryItem } from "./classify.ts";

const CLASSES = ["StackableCurrency", "Omen", "SoulCore", "MapFragment", "PinnacleKeyStackable", "VaultKey", "Breachstone", "ExpeditionLogbook",
  "BrequelFruit", "UltimatumKey", "TowerAugmentation", "AtlasCurrency", "IncubatorStackable", "UncutSkillGemStackable", "UncutSupportGemStackable", "UncutReservationGemStackable"];
const FIELDS = "items.name=name,items.class_id=cls,items.description=description,items.help_text=help,items.drop_text=source,items.drop_level=level,items.drop_enabled=enabled,items.drop_areas=areas,items.drop_monsters=monsters,items.tags=tags,items.release_version=added,items.removal_version=removed,items._pageName=page";

export async function fetchLibrary(): Promise<LibraryItem[]> {
  const out: LibraryItem[] = [];
  const seen = new Set<string>();
  for (let offset = 0; offset < 5000; offset += 500) {
    const q = new URLSearchParams({
      action: "cargoquery", format: "json", tables: "items", fields: FIELDS, limit: "500", offset: String(offset),
      where: `items.class_id IN (${CLASSES.map((c) => `'${c}'`).join(",")})`, order_by: "items.name",
    });
    const res = await fetch(`https://www.poe2wiki.net/w/api.php?${q}`, { headers: { "User-Agent": "poe-central-local/0.1 (personal hobby app)" }, signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`The wiki answered ${res.status}`);
    const rows = ((await res.json()) as { cargoquery?: { title: Record<string, string | null> }[] }).cargoquery ?? [];
    for (const { title: r } of rows) {
      const name = clean(r.name);
      if (!name || seen.has(name) || r.removed || /^\[?DNT|UNUSED/i.test(name)) continue;
      seen.add(name);
      out.push(classify({
        name, cls: r.cls ?? "", description: clean(r.description), help: clean(r.help), source: clean(r.source), level: Number(r.level) || 0,
        enabled: r.enabled !== "0", tags: (r.tags ?? "").split(",").filter(Boolean), added: r.added ?? "", page: clean(r.page) || name,
      }));
    }
    if (rows.length < 500) break;
  }
  if (out.length < 200) throw new Error("The wiki returned too few items, so the old library was kept");
  return out;
}


export type Icons = { fetchedAt: string; items: Record<string, [string, number, number]>; gems: Record<string, string>; skills: Record<string, string>; };
async function rows(params: Record<string, string>): Promise<Record<string, string | null>[]> {
  const out: Record<string, string | null>[] = [];
  for (let offset = 0; offset < 20000; offset += 500) {
    const q = new URLSearchParams({ action: "cargoquery", format: "json", limit: "500", offset: String(offset), ...params });
    const res = await fetch(`https://www.poe2wiki.net/w/api.php?${q}`, { headers: { "User-Agent": "poe-central-local/0.1 (personal hobby app)" }, signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`The wiki answered ${res.status}`);
    const page = ((await res.json()) as { cargoquery?: { title: Record<string, string | null> }[] }).cargoquery ?? [];
    out.push(...page.map((r) => r.title));
    if (page.length < 500) break;
  }
  return out;
}
/** Which picture belongs to which item, gem and skill. Only file names: the pictures are fetched when first shown. */
export async function fetchIcons(): Promise<Icons> {
  const file = (v?: string | null) => clean(v).replace(/^File:/, "");
  const out: Icons = { fetchedAt: new Date().toISOString(), items: {}, gems: {}, skills: {} };
  // Items that are still in the game come first, so an old item never takes the name of a current one.
  const items = await rows({ tables: "items", fields: "items.name=name,items.class_id=cls,items.inventory_icon=icon,items.size_x=w,items.size_y=h,items.removal_version=removed",
    where: "items.inventory_icon IS NOT NULL AND items.class_id NOT IN ('Microtransaction','HideoutDoodad','QuestItem','InstanceLocalItem')", order_by: "items.name,items._pageName" });
  for (const r of items.sort((a, b) => Number(!!a.removed) - Number(!!b.removed))) {
    const name = clean(r.name), icon = file(r.icon);
    if (!name || !icon) continue;
    if (/Gem$/.test(r.cls ?? "")) out.gems[name] ??= icon; else out.items[name] ??= [icon, Number(r.w) || 1, Number(r.h) || 1];
  }
  for (const r of await rows({ tables: "skill", fields: "skill.active_skill_name=name,skill.skill_icon=icon,skill.skill_id=id", where: "skill.skill_icon IS NOT NULL", order_by: "skill.skill_id" })) {
    const name = clean(r.name), icon = file(r.icon);
    if (name && icon) out.skills[name] ??= icon;
  }
  if (Object.keys(out.items).length < 500 || Object.keys(out.skills).length < 200) throw new Error("The wiki returned too few icons, so the old list was kept");
  return out;
}
