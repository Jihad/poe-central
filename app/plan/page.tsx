import { Act } from "@/components/actions";
import { signedIn } from "@/lib/auth";
import { listPlan } from "@/lib/db";
import { PlanForm } from "./form";
export const metadata = { title: "Plan" };
export default async function Page() {
  const items = listPlan((await signedIn()).id);
  return <><header className="stack"><h1>Plan</h1><p className="lede">What you want to do next on your character. The other pages can add to it.</p></header><PlanForm />
    {items.length ? <div>{items.map((i) => <div className="line" key={i.id} style={{ gridTemplateColumns: "minmax(0,1fr) auto" }}><div className="stack tight"><h3 style={i.done ? { textDecoration: "line-through", color: "var(--dim)" } : undefined}>{i.title}</h3>{i.note && (i.note.includes("\n") ? <details><summary>{i.note.split("\n")[0]}</summary><p className="soft pre">{i.note.split("\n").slice(1).join("\n")}</p></details> : <p className="soft">{i.note}</p>)}</div>
      <div className="row"><Act className="btn mini" url="/api/plan" method="PATCH" data={{ id: i.id, done: !i.done }}>{i.done ? "Reopen" : "Mark done"}</Act><Act className="btn mini" url="/api/plan" method="DELETE" data={{ id: i.id }}>Remove</Act></div></div>)}</div>
      : <p className="soft">Nothing planned yet. Use "Add to plan" on Overview or Upgrades.</p>}</>;
}
