// Rebuilds data/library.json from the wiki. The app can also do this from the Library page.
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fetchLibrary } from "../lib/wiki.ts";
const items = await fetchLibrary();
writeFileSync(path.join(process.env.POE_CENTRAL_SAVED ?? path.join(import.meta.dirname, "../data"), "library.json"), JSON.stringify({ fetchedAt: new Date().toISOString(), items }));
console.log(`${items.length} items saved`);
