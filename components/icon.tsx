"use client";
import { useState } from "react";
/** `src` can hold several addresses with spaces between them. Each is tried in turn, and the first letter is the last resort. */
function useSource(src?: string) {
  const [miss, setMiss] = useState({ src, n: 0 }), n = miss.src === src ? miss.n : 0;
  return { at: src?.split(" ")[n], next: () => setMiss({ src, n: n + 1 }) };
}
const checked = (next: () => void) => (el: HTMLImageElement | null) => { if (el?.complete && el.naturalWidth === 0 && el.currentSrc) next(); };
/** A price picture: our own copy, or poe.ninja's when the server could not get one. */
export function Icon({ src, name }: { src?: string; name: string }) {
  const { at, next } = useSource(src && `/api/icon?u=${encodeURIComponent(src)} ${encodeURI(src)}`);
  // eslint-disable-next-line @next/next/no-img-element
  return at ? <img key={at} src={at} alt="" loading="lazy" referrerPolicy="no-referrer" width={38} height={38} ref={checked(next)} onError={next} /> : <span className="noicon" aria-hidden>{name[0]}</span>;
}
/** A game picture. Size 0 fills its frame. */
export function Pic({ src, name, size }: { src?: string; name: string; size: number }) {
  const { at, next } = useSource(src);
  const box = size ? { width: size, height: size } : { width: "100%", height: "100%" };
  // eslint-disable-next-line @next/next/no-img-element
  return at ? <img key={at} src={at} alt="" style={box} loading="lazy" referrerPolicy="no-referrer" ref={checked(next)} onError={next} /> : <span className="nopic" style={box} aria-hidden>{name[0]}</span>;
}
export function Spark({ data, label }: { data: number[]; label: string }) {
  if (data.length < 2) return null;
  const lo = Math.min(...data), hi = Math.max(...data), w = 92, h = 26, y = (v: number) => h - 3 - ((v - lo) / (hi - lo || 1)) * (h - 6);
  return <svg width={w} height={h} role="img" aria-label={label}><title>{label}</title><polyline fill="none" stroke="var(--soft)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" points={data.map((v, i) => `${(i / (data.length - 1)) * (w - 8) + 4},${y(v)}`).join(" ")} /><circle cx={w - 4} cy={y(data[data.length - 1])} r="3" fill="var(--ink)" /></svg>;
}
