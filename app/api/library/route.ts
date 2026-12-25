import { api } from "@/lib/api";
import { refreshLibrary } from "@/lib/reference";
export const POST = api(async () => ({ count: await refreshLibrary() }));
