import Link from "next/link";
import type { Snapshot } from "@/lib/types";

const PAGES = [["/build", "Overview"], ["/how", "How it works"], ["/upgrade", "Upgrades"], ["/guide", "Guide"]] as const;
/** Shown on top of a friend's build, because the sidebar always leads to your own. */
export function Viewing({ snap, at }: { snap: Snapshot; at: (typeof PAGES)[number][0] }) {
  if (!snap.owner) return null;
  return <div className="notice viewing"><span>You are looking at <b>{snap.owner}</b>&apos;s build. You can check everything, but only {snap.owner} can change it.</span>
    <nav className="chips" aria-label={`Pages about ${snap.name}`}>{PAGES.map(([href, label]) => <Link key={href} className="chip" href={`${href}?b=${snap.id}`} aria-current={href === at ? "true" : undefined}>{label}</Link>)}<Link className="chip" href="/builds">Back to Builds</Link></nav></div>;
}
