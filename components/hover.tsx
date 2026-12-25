"use client";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";

let closeOpen: (() => void) | null = null, held = false;
/**
 * A trigger that shows a card. Mouse: hover. Keyboard: focus. Touch: tap. A click keeps the card open.
 * The pointer can move onto the card: a neighbour only takes over when the pointer rests on it.
 *  Escape closes it without moving focus.
 */
export function Hover({ card, children, className = "", label, onPick, pressed, style }: { card: React.ReactNode; children: React.ReactNode; className?: string; label?: string; onPick?: () => void; pressed?: boolean; style?: React.CSSProperties }) {
  const [open, setOpen] = useState(false);
  const pinned = useRef(false), timer = useRef<ReturnType<typeof setTimeout>>(undefined), trigger = useRef<HTMLButtonElement>(null), box = useRef<HTMLDivElement>(null), id = useId();
  const hide = useCallback(() => { clearTimeout(timer.current); pinned.current = false; setOpen(false); if (closeOpen === hide) { closeOpen = null; held = false; } }, []);
  const show = useCallback(() => { clearTimeout(timer.current); if (closeOpen !== hide) { closeOpen?.(); held = false; } closeOpen = hide; setOpen(true); }, [hide]);
  const later = (fn: () => void, ms: number) => { clearTimeout(timer.current); timer.current = setTimeout(fn, ms); };
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") hide(); };
    const down = (e: PointerEvent) => { if (!box.current?.contains(e.target as globalThis.Node) && !trigger.current?.contains(e.target as globalThis.Node)) hide(); };
    addEventListener("keydown", key); addEventListener("pointerdown", down);
    return () => { removeEventListener("keydown", key); removeEventListener("pointerdown", down); };
  }, [open, hide]);
  useLayoutEffect(() => {
    const c = box.current, t = trigger.current;
    if (!open || !c || !t) return;
    c.showPopover?.();
    const place = () => {
      const r = t.getBoundingClientRect(), w = c.offsetWidth, h = c.offsetHeight, W = document.documentElement.clientWidth, H = innerHeight, gap = 8;
      if (r.bottom < 0 || r.top > H) { hide(); return; }
      let x = r.right + gap, y = r.top - 8;
      if (x + w > W - gap) x = r.left - gap - w;
      // No room on either side: go below, or above when that is where the space is.
      if (x < gap) { x = Math.min(Math.max(gap, r.left), W - w - gap); y = r.bottom + gap + h > H && r.top > H - r.bottom ? r.top - gap - h : r.bottom + gap; }
      c.style.left = `${x}px`; c.style.top = `${Math.max(gap, Math.min(y, H - h - gap))}px`;
    };
    place();
    addEventListener("scroll", place, { passive: true, capture: true }); addEventListener("resize", place);
    return () => { removeEventListener("scroll", place, { capture: true }); removeEventListener("resize", place); };
  }, [open, hide]);
  const mouse = (fn: () => void) => (e: React.PointerEvent) => { if (e.pointerType === "mouse") fn(); };
  return <><button ref={trigger} type="button" className={`tip ${className}`} style={style} aria-label={label} aria-pressed={pressed} aria-describedby={open ? id : undefined}
    onPointerEnter={mouse(() => { if (open) clearTimeout(timer.current); else later(() => { if (!held) show(); }, closeOpen ? 160 : 90); })} onPointerLeave={mouse(() => { if (!pinned.current) later(hide, 280); })}
    onFocus={(e) => { if (e.target.matches(":focus-visible")) show(); }} onBlur={(e) => { if (box.current?.contains(e.relatedTarget)) return; if (e.relatedTarget || !pinned.current) later(hide, 60); }}
    onClick={() => { if (onPick) { hide(); onPick(); return; } if (open && pinned.current) hide(); else { show(); pinned.current = held = true; } }}>{children}</button>
    {open && <div ref={box} id={id} role="tooltip" popover="manual" className="card" tabIndex={-1} onBlur={(e) => { if (!box.current?.contains(e.relatedTarget) && e.relatedTarget !== trigger.current) hide(); }} onPointerEnter={mouse(() => clearTimeout(timer.current))} onPointerLeave={mouse(() => { if (!pinned.current) later(hide, 280); })}>{card}</div>}</>;
}
