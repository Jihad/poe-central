"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Hover } from "./hover";

type Page = { href: string; label: string; icon: string };
/** Every page of the site. A new page or tool is one line here: it shows up in its section's sidebar. */
const SECTIONS: { name: string; pages: Page[] }[] = [
  { name: "My Build", pages: [
    { href: "/", label: "Home", icon: "M4 11l8-7 8 7M6 9.500V20h12V9.500M10 20v-6h4v6" },
    { href: "/builds", label: "Builds", icon: "M12 4l8 4-8 4-8-4zM4 12l8 4 8-4M4 16l8 4 8-4" },
    { href: "/build", label: "Overview", icon: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4 21c0-5 3.500-7 8-7s8 2 8 7" },
    { href: "/how", label: "How it works", icon: "M5 7a2 2 0 1 0 0 .01M5 17a2 2 0 1 0 0 .01M19 12a2 2 0 1 0 0 .01M7 7.500l10 4M7 16.500l10-4" },
    { href: "/upgrade", label: "Upgrades", icon: "M12 20V5M5 12l7-7 7 7" },
    { href: "/build/compare", label: "Compare", icon: "M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4" },
    { href: "/guide", label: "Follow a guide", icon: "M6 21V4h11l-2.500 4L17 12H6" },
    { href: "/plan", label: "Plan", icon: "M4 6l1.500 1.500L8 5M4 12l1.500 1.500L8 11M4 18l1.500 1.500L8 17M12 6h8M12 12h8M12 18h8" }] },
  { name: "Learn", pages: [
    { href: "/atlas", label: "Currency atlas", icon: "M9 4a5 5 0 1 0 0 10A5 5 0 0 0 9 4M15.500 10.200a5 5 0 1 1-5.300 5.600" },
    { href: "/shadow", label: "Shadow codex", icon: "M20 4l-1 5-9 9-4-4 9-9zM5 13l6 6M8 16l-4 4" },
    { href: "/glossary", label: "Glossary", icon: "M12 6c-2-1.500-5-2-8-2v14c3 0 6 .5 8 2 2-1.500 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14" }] },
  { name: "Economy", pages: [
    { href: "/market", label: "Market", icon: "M4 4v16h16M7 15l4-5 3 3 5-7" }] },
];
const Draw = ({ d }: { d: string }) => <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden><path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;

/** The page in the address, or the closest one above it. */
function locate(path: string) {
  const all = SECTIONS.flatMap((section) => section.pages.map((page) => ({ section, page })));
  return all.filter(({ page }) => path === page.href || (page.href !== "/" && path.startsWith(`${page.href}/`))).sort((a, b) => b.page.href.length - a.page.href.length)[0];
}

/** Sections across the top, the current section's pages on the left. */
export function Shell({ folded, user, status, picker, children }: { folded: boolean; user?: string; picker?: React.ReactNode; status: string[]; children: React.ReactNode }) {
  const here = locate(usePathname()), section = here?.section ?? SECTIONS[0], [small, setSmall] = useState(folded);
  const fold = () => { setSmall(!small); document.cookie = `sidebar=${small ? "open" : "folded"}; path=/; max-age=31536000; samesite=lax`; };
  if (!user) return <><header className="bar"><span className="brand">PoE Central</span></header><main id="main">{children}</main></>;
  return <><a className="skip" href="#main">Skip to the page</a>
    <header className="bar"><Link className="brand" href="/">PoE Central</Link>
      <nav aria-label="Sections">{SECTIONS.map((s) => <Link key={s.name} href={s === SECTIONS[0] ? "/build" : s.pages[0].href} aria-current={s === here?.section ? "true" : undefined}>{s.name}</Link>)}</nav>
      <Hover className="info" label="About the data" card={<><header className="NODE"><b>Where the numbers come from</b></header><ul>{status.map((t) => <li key={t}>{t}</li>)}</ul></>}><Draw d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 11v5M12 7.800v.1" /></Hover>
      <details className="account"><summary aria-label={`Account: ${user}`}><Draw d="M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4 21c0-5 3.500-7 8-7s8 2 8 7" /><span>{user}</span></summary><div><button type="button" className="btn" onClick={async () => { await fetch("/api/auth/sign-out", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }); location.href = "/login"; }}>Sign out</button></div></details></header>
    <div className={`shell ${small ? "folded" : ""}`}>
      <aside className="rail"><nav aria-label={section.name}>{section.pages.map((p) => <Link key={p.href} href={p.href} aria-current={p === here?.page ? "page" : undefined}><Draw d={p.icon} /><span>{p.label}</span></Link>)}</nav>
        <button type="button" className="fold" aria-expanded={!small} onClick={fold}><Draw d={small ? "M4 5h16v14H4zM9 5v14M13 9l3 3-3 3" : "M4 5h16v14H4zM9 5v14M16 9l-3 3 3 3"} /><span>{small ? "Expand" : "Collapse"}<span className="sr"> sidebar</span></span></button></aside>
      <div className="page">{picker}<main id="main" tabIndex={-1}>{children}</main></div></div></>;
}
