// Rebuilds data/icons.json (picture names for items, gems, skills and passives) from the wiki.
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fetchIcons } from "../lib/wiki.ts";
const icons = await fetchIcons();
writeFileSync(path.join(process.env.POE_CENTRAL_SAVED ?? path.join(import.meta.dirname, "../data"), "icons.json"), JSON.stringify(icons));
console.log(Object.entries(icons).map(([k, v]) => `${k}: ${typeof v === "string" ? v : Object.keys(v).length}`).join(", "));
