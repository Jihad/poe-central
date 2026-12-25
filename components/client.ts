"use client";
export async function call<T = unknown>(url: string, method: string, data?: unknown, job?: string): Promise<T> {
  const r = await fetch(url, { method, headers: { "Content-Type": "application/json", ...(job && { "x-job": job }) }, body: data === undefined ? undefined : JSON.stringify(data) });
  const j = await r.json().catch(() => ({ error: "The app did not answer. Is it still running?" }));
  if (!r.ok) throw new Error(j.error ?? "Something went wrong");
  return j as T;
}
export const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
