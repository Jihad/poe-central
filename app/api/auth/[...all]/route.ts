import { auth } from "@/lib/auth";
const handle = async (req: Request) => (await auth()).handler(req);
export { handle as GET, handle as POST };
