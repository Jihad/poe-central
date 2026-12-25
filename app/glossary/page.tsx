import { reference } from "@/lib/reference";
import { Glossary } from "./glossary";
export const metadata = { title: "Glossary" };
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  return <><header className="stack"><h1>Glossary</h1><p className="lede">The game's own explanations, in one place. Underlined words open their entry.</p></header><Glossary key={q} words={[...reference().keywords].sort((a, b) => a.name.localeCompare(b.name))} start={q} /></>;
}
