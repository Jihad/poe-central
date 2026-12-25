export type RawItem = { name: string; cls: string; description: string; help: string; source: string; level: number; enabled: boolean; tags: string[]; added: string; page: string };
export type LibraryItem = RawItem & { family: string; origin: string; action: string; target: string[] };

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#039": "'", "#39": "'", nbsp: " " };
const decode = (s: string) => s.replace(/&(amp|lt|gt|quot|#0?39|nbsp);/g, (_, e: string) => ENT[e] ?? "");

/** Wiki markup to plain text. The API escapes twice, so decode twice. */
export function clean(s: string | null | undefined): string {
  return decode(decode(s ?? ""))
    .replace(/<span class="hoverbox__display[\s\S]*?(?:<\/span>){2,}/g, "")
    .replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")
    .replace(/\[\[File:[^\]]*\]\]/g, "").replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/'''?/g, "").replace(/Stack Size: ?[\s\S]*$/, "").replace(/[ \t]+/g, " ").replace(/\n{2,}/g, "\n").trim();
}

const first = (rules: [RegExp, string][], text: string, fallback: string) => rules.find(([re]) => re.test(text))?.[1] ?? fallback;

const ORIGINS: [RegExp, string][] = [
  [/aldur's legacy/i, "Made from uniques (Aldur's Legacy)"],
  [/soul core with a core destabiliser/i, "Atziri's Temple"],
  [/azmeri|wisp|hunted by/i, "Azmeri spirits"],
  [/ezomyte megaliths|bodach|rhoa/i, "Specific areas and monsters"],
  [/masterwork rune|runeforging/i, "Crafted from other runes"],
  [/citadel|arbiter of ash|xesht|trialmaster|sentinel of|origin spark|raven trickster|reliquary/i, "Pinnacle and citadel bosses"],
  [/cannot be obtained|currently unknown|drops from \?/i, "Not obtainable or unknown"],
  [/castle|conquerors of wraeclast|sanguar|sevira|bloodbound|warlord of/i, "Conquerors of Wraeclast"],
  [/verisium|runeshape|farrow/i, "Verisium Remnants"],
  [/wombgift|genesis tree|breach|hiveborn|aberration/i, "Breach and Genesis Tree"],
  [/delirium|simulacrum/i, "Delirium"],
  [/abyss/i, "Abyss"],
  [/ritual/i, "Ritual"],
  [/expedition|logbook|runic monsters|dannig|olroth/i, "Expedition"],
  [/atziri|temple|vaal ruins|incursion/i, "Atziri's Temple"],
  [/sekhema|sacred water|sanctum/i, "Trial of the Sekhemas"],
  [/trial of chaos|ultimatum/i, "Trial of Chaos"],
  [/perfect essence|essence/i, "Essences"],
  [/king in the mists/i, "Ritual"],
  [/salvag|disenchant/i, "Salvage and disenchant"],
  [/allocat|spycraft|is active/i, "Atlas passives"],
];
const TAG_ORIGINS: [RegExp, string][] = [
  [/essence/, "Essences"], [/verisium|mushrune/, "Verisium Remnants"], [/catalyst|breachstone/, "Breach and Genesis Tree"],
  [/incursion/, "Atziri's Temple"], [/expedition/, "Expedition"], [/affliction/, "Delirium"],
];
const FAMILIES: [RegExp, string][] = [
  [/^Omen /, "Omens"], [/Essence/, "Essences"], [/Catalyst/, "Catalysts"], [/Liquid (?!Verisium)/, "Liquid Emotions"], [/Alloy|Verisium|Starlit Ore/, "Verisium"],
  [/Soul Core|Thesis/, "Soul cores"], [/Idol|^Carved /, "Idols"], [/Rune\b|Runeshape/, "Runes"], [/Flux|Artifact|Logbook|Exotic Coinage/, "Expedition"],
  [/Collarbone|Jawbone|Rib$|Cranium|Vertebrae|Gaze$/, "Abyssal bones"], [/Bloodvial|Sanguar (Thread|Resin|Oil)|(Auric|Eternal|Vermilion) Gold|Hide$|(Crimson|Sanguine|Sovereign) Iron|Bloodstone/, "Forgemarks"],
  [/^Uncut/, "Uncut gems"], [/Shard$|Splinter/, "Shards"], [/Tablet/, "Tablets"], [/Wombgift/, "Wombgifts"],
];
const ACTIONS: [RegExp, string][] = [
  [/desecrate/i, "Desecrate"],
  [/reforge|forgemark/i, "Reforge"],
  [/bloodmark/i, "Reforge"],
  [/transforms a random/i, "Convert a resistance"],
  [/foresee/i, "Preview a craft"],
  [/corruption enchantment/i, "Corrupt"],
  [/uncut|creates a .*gem|skills? on an item to level/i, "Gems"],
  [/support gem sockets|augment socket/i, "Sockets"],
  [/opens?|encounter|to a map|to a castle/i, "Open an encounter"],
  [/fracture a random/i, "Lock a modifier"],
  [/copy of an item/i, "Copy an item"],
  [/corrupt/i, "Corrupt"],
  [/removes? a random modifier and augments?|removes? .* and (adds?|augments?)/i, "Swap a modifier"],
  [/upgrades? a|upgrades? an/i, "Upgrade rarity"],
  [/augments?|adds? a new|adds? .*modifier/i, "Add a modifier"],
  [/removes? .*modifier/i, "Remove a modifier"],
  [/randomis|numeric values/i, "Reroll values"],
  [/quality/i, "Add quality"],
  [/socket/i, "Sockets"],
  [/identif/i, "Identify"],
  [/while this item is active/i, "Steer another currency"],
  [/anoint|instil/i, "Anoint"],
];
const TARGETS: [RegExp, string][] = [
  [/waystone/i, "Waystones"], [/\bgems?\b/i, "Gems"], [/martial weapon|weapon|staff|wand|sceptre|spear|bow|dagger|sword|mace/i, "Weapons"],
  [/armour(?! break)|helmet|gloves|boots|shield|focus|buckler/i, "Armour"], [/ring|amulet|belt|jewellery/i, "Jewellery"], [/jewel(?!l)/i, "Jewels"], [/flask|charm/i, "Flasks and charms"], [/tablet/i, "Tablets"],
];

export function classify(r: RawItem): LibraryItem {
  const tagText = r.tags.join(" ");
  let family = first(FAMILIES, r.name, "");
  if (!family) family = r.cls === "Omen" ? "Omens" : r.cls === "SoulCore" ? "Runes" : r.cls === "TowerAugmentation" ? "Tablets"
    : /Key|Fragment|Breachstone/.test(r.cls) ? "Keys and fragments" : /quality_currency/.test(tagText) ? "Quality" : "Core currency";
  let origin = r.source ? first(ORIGINS, r.source, "") : "";
  if (!origin) origin = first(TAG_ORIGINS, tagText, "");
  if (!origin && r.cls === "Omen") origin = "Ritual";
  if (!origin) origin = r.source ? "Special sources" : "General drops";
  const does = `${r.description}\n${r.help}`;
  const action = r.cls === "SoulCore" ? "Socket into gear" : r.cls === "Omen" ? "Steer another currency"
    : family === "Keys and fragments" ? "Open an encounter" : /Shard$|Splinter/.test(r.name) ? "Combine into a full item" : first(ACTIONS, r.description, "Material or turn-in");
  const target = TARGETS.filter(([re]) => re.test(does)).map(([, t]) => t);
  return { ...r, family, origin, action, target: target.length ? target : ["Any gear"] };
}
