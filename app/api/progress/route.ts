import { api } from "@/lib/api";
import { progress } from "@/lib/progress";
/** How far the request with this id is. The page asks this while it waits. */
export const GET = api(async (req, _ctx, user) => progress(new URL(req.url).searchParams.get("job") ?? "", user.id));
