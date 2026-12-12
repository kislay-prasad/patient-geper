import { useEffect, type RefObject } from "react";

const MOVED = 6; // px: less than this is a tap, not a drag

/**
 * Lets the patient pick an element up by its handle and put it anywhere on the screen. A tap on the handle still works
 * as a tap; only a move of a few pixels starts the drag. It stays inside the window.
 */
export function useDraggable(box: RefObject<HTMLElement>, isHandle: (target: Element) => boolean) {
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let from: { x: number; y: number; left: number; top: number } | null = null;
    let moved = false;
    const place = (left: number, top: number) => {
      const r = el.getBoundingClientRect();
      el.style.left = `${Math.min(Math.max(0, left), Math.max(0, window.innerWidth - r.width))}px`;
      el.style.top = `${Math.min(Math.max(0, top), Math.max(0, window.innerHeight - r.height))}px`;
      el.style.right = "auto";
      el.style.bottom = "auto";
    };
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || !(e.target instanceof Element) || !isHandle(e.target)) return;
      const r = el.getBoundingClientRect();
      from = { x: e.clientX, y: e.clientY, left: r.left, top: r.top };
      moved = false;
    };
    const move = (e: PointerEvent) => {
      if (!from) return;
      if (!moved && Math.hypot(e.clientX - from.x, e.clientY - from.y) < MOVED) return;
      moved = true;
      place(from.left + e.clientX - from.x, from.top + e.clientY - from.y);
    };
    const up = () => { from = null; };
    const keepInside = () => { if (el.style.left) { const r = el.getBoundingClientRect(); place(r.left, r.top); } };
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("resize", keepInside);
    return () => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("resize", keepInside);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
