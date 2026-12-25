import "@fontsource/grenze/500.css";
import "@fontsource/grenze/600.css";
import "@fontsource-variable/atkinson-hyperlegible-next";
import "./globals.css";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Shell } from "@/components/nav";
import { me } from "@/lib/auth";
import { engineStatus } from "@/lib/engine";
import { day } from "@/lib/format";
import { library } from "@/lib/reference";

export const metadata: Metadata = { title: { default: "PoE Central", template: "%s · PoE Central" }, robots: { index: false, follow: false } };
export default async function Layout({ children }: { children: React.ReactNode }) {
  const folded = (await cookies()).get("sidebar")?.value === "folded";
  const e = engineStatus();
  return <html lang="en"><body>
    <Shell folded={folded} user={(await me())?.name} status={[e.ready ? `Calculations: Path of Building ${e.version}` : "The calculation engine is not installed", library().fetchedAt ? `Item facts: PoE2 Wiki, read ${day(library().fetchedAt)}` : "Item facts: not downloaded yet", "Prices: poe.ninja"]}>{children}</Shell>
  </body></html>;
}
