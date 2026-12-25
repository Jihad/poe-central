import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";
/** A quick look for a login cookie. Pages and routes that hold personal data check the session itself. */
export function proxy(req: NextRequest) {
  if (getSessionCookie(req)) return;
  if (req.nextUrl.pathname.startsWith("/api/")) return Response.json({ error: "Please sign in first" }, { status: 401 });
  return NextResponse.redirect(new URL("/login", req.url));
}
export const config = { matcher: ["/((?!login|api/auth|_next|.*\\.(?:ico|png|svg)$).*)"] };
