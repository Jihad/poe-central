import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth, inviteOnly, me } from "@/lib/auth";
import { accounts, unclaimed } from "@/lib/db";
import { allowed } from "@/lib/hosts";
import { LoginForm } from "./form";
export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";
export default async function Page() {
  const host = (await headers()).get("host") ?? "";
  if (!allowed(host)) return <section className="login stack"><h1>Almost there</h1><p>This site does not know the address {host} yet. Set POE_CENTRAL_URL to https://{host} on the server and deploy again.</p></section>;
  await auth();
  if (await me()) redirect("/builds");
  return <LoginForm first={accounts() === 0} takesOver={unclaimed()} invite={inviteOnly} />;
}
