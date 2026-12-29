export type Stats = Record<string, number> & { Damage: number };
export type Gem = { name: string; level: number; quality: number; support: boolean; enabled: boolean; unknown?: boolean; icon?: string; description?: string; tags?: string; tier?: number; lineage?: boolean; lines?: string[] };
export type Skill = { index: number; name: string; enabled: boolean; slot?: string; inFull: boolean; gems: Gem[] };
export type Mod = { text: string; kind?: "enchant" | "rune" | "implicit" | "explicit"; how?: "desecrated" | "fractured" | "crafted" | "mutated"; unread?: boolean };
export type Rune = { name: string; icon?: string };
export type Item = { slot: string; name?: string; base?: string; rarity?: string; raw?: string; level?: number; mods?: Mod[]; type?: string; quality?: number; corrupted?: boolean; sockets?: number; runes?: Rune[]; icon?: string; weapon?: { dps?: number; physical?: number; elemental?: number; chaos?: number; speed?: number; crit?: number }; armour?: Partial<Record<"Armour" | "Evasion" | "EnergyShield" | "Ward" | "Block", number>>; needs?: Partial<Record<"Str" | "Dex" | "Int", number>> };
export type Node = { id: number; name: string; stats: string[]; ascendancy?: string; icon?: string; count?: number };
export type Summary = {
  level: number; class: string; ascendancy: string; treeVersion: string; stats: Stats; skills: Skill[]; items: Item[];
  notables: Node[]; keystones: Node[]; small?: Node[]; version?: number; mainGroup: number; points: { used: number; ascendancy: number }; enemy: string; resistancePenalty: number;
};
export type Snapshot = { id: number; build: number; name: string; createdAt: string; demo: boolean; summary: Summary; /** The name of the friend it belongs to, when it is not your own. */ owner?: string };
export type SnapshotMeta = { id: number; build: number; name: string; createdAt: string; demo: boolean; level: number; class: string; ascendancy: string; skill: string; damage: number; ehp: number };
/** One character with its saved versions, newest first. */
export type Build = { id: number; name: string; mine: boolean; source: string; syncedAt: string; active: boolean; versions: SnapshotMeta[] };
/** Another account with what it saved. */
export type Friend = { name: string; builds: Build[] };
/** One build in the list above every page, whoever it belongs to. */
export type Choice = { id: number; name: string; /** The friend it belongs to, when it is not your own. */ owner?: string; group: string; versions: { id: number; label: string }[] };
export type PlanItem = { id: number; title: string; note: string; done: boolean; createdAt: string };
export type Price = { name: string; category: string; image: string; divine: number; exalted: number; volume: number; change: number; spark: number[]; url: string };
export type Market = { league: string; leagues: string[]; fetchedAt: string; perDivine: { exalted: number; chaos: number }; prices: Price[]; failed: string[] };
