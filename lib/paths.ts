import path from "node:path";
export const ROOT = process.env.POE_CENTRAL_ROOT ?? process.cwd();
export const DATA = path.join(/*turbopackIgnore: true*/ ROOT, "data");
/** What has to outlive an update: accounts, builds, downloaded facts and pictures. Online this is the volume. */
export const SAVED = process.env.POE_CENTRAL_SAVED ?? DATA;
export const ENGINE = path.join(/*turbopackIgnore: true*/ ROOT, "engine");
