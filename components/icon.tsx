"use client";
import { useState } from "react";
export function Icon({ src, name }: { src?: string; name: string }) {
  const [bad, setBad] = useState(false);
  // eslint-disable-next-line @next/next/no-img-element
  return src && !bad ? <img src={`/api/icon?u=${encodeURIComponent(src)}`} alt="" loading="lazy" width={38} height={38} onError={() => setBad(true)} /> : <span className="noicon" aria-hidden>{name[0]}</span>;
}
/** A game picture from our own icon route. Size 0 fills its frame. Falls back to the first letter. */
export function Pic({ src, name, size }: { src?: string; name: string; size: number }) {
  const [bad, setBad] = useState(false);
  const box = size ? { width: size, height: size } : { width: "100%", height: "100%" };
  // eslint-disable-next-line @next/next/no-img-element
  return src && !bad ? <img src={src} alt="" style={box} loading="lazy" ref={(el) => { if (el?.complete && el.naturalWidth === 0 && el.currentSrc) setBad(true); }} onError={() => setBad(true)} /> : <span className="nopic" style={box} aria-hidden>{name[0]}</span>;
}
export function Spark({ data, label }: { data: number[]; label: string }) {
  if (data.length < 2) return null;
  const lo = Math.min(...data), hi = Math.max(...data), w = 92, h = 26, y = (v: number) => h - 3 - ((v - lo) / (hi - lo || 1)) * (h - 6);
  return <svg width={w} height={h} role="img" aria-label={label}><title>{label}</title><polyline fill="none" stroke="var(--soft)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" points={data.map((v, i) => `${(i / (data.length - 1)) * (w - 8) + 4},${y(v)}`).join(" ")} /><circle cx={w - 4} cy={y(data[data.length - 1])} r="3" fill="var(--ink)" /></svg>;
}
