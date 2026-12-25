"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { call, message } from "@/components/client";
export function PlanForm() {
  const router = useRouter(); const [t, set] = useState(""), [error, setError] = useState("");
  return <form className="row" onSubmit={async (e) => { e.preventDefault(); setError(""); try { await call("/api/plan", "POST", { title: t }); set(""); router.refresh(); } catch (x) { setError(message(x)); } }}>
    <input aria-label="New step" style={{ flex: "1 1 260px" }} value={t} onChange={(e) => set(e.target.value)} placeholder="Farm Delirium for a better amulet" maxLength={200} /><button className="btn" disabled={!t.trim()}>Add step</button>{error && <span className="bad" role="alert">{error}</span>}</form>;
}
