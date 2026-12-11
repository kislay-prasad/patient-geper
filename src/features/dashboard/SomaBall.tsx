import { useEffect, useRef } from "react";
import { SomaIntro } from "./SomaIntro";
import { drawFace, motionOf, type Face } from "../../utils/soma-face";

const NEAR = 60; // px outside the ball where it already notices the cursor
const AFTER_TOUCH = 2200; // ms it keeps wobbling, and pulling a face, after a tap
const STIRRED = 20; // how far its edge moves with the cursor close by, in % of its width

/**
 * The ball's corner curves at a moment: all 50% is a circle, and `much` is how far they stray from it. The two curves
 * along each side always add up to 100%: any more and the browser shrinks them all, and the shape turns round again.
 */
export function liquidShape(seconds: number, much: number): string {
  const [top, bottom, left, right] = [[3.1, 0], [3.9, 2.4], [4.6, 1.1], [3.4, 4]].map(([speed, start]) => much * Math.sin(seconds * speed! + start!));
  const percent = (values: number[]) => values.map((v) => `${(50 + v).toFixed(2)}%`).join(" ");
  return `${percent([top!, -top!, bottom!, -bottom!])} / ${percent([left!, right!, -right!, -left!])}`;
}

/**
 * SOMA's glass ball. It moves like water, and more so when the cursor comes near. Its two dots show what it is doing
 * (`face`), and a tap makes it jump and pull a face, except when the matter is serious.
 */
export function SomaBall({ face = "waiting", intro = false, onIntroDone }: { face?: Face; intro?: boolean; onIntroDone?: () => void }) {
  const ball = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const wanted = useRef(face);
  wanted.current = face;

  useEffect(() => {
    if (!("CanvasRenderingContext2D" in window)) return;
    const quiet = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches; // faces still change, nothing moves
    let frame = 0;
    let near = false;
    let touchedAt = -Infinity;
    let clicks = 0;
    let much = 3;
    let shown: Face = "waiting";
    let shownAt = 0;

    const distance = (e: PointerEvent) => {
      const at = ball.current?.getBoundingClientRect();
      return at ? Math.hypot(e.clientX - at.left - at.width / 2, e.clientY - at.top - at.height / 2) - at.width / 2 : Infinity;
    };
    const moved = (e: PointerEvent) => { near = distance(e) < NEAR; };
    const touched = (e: PointerEvent) => {
      if (distance(e) >= 12 || wanted.current === "calm") return;
      touchedAt = performance.now();
      clicks++;
    };
    const step = (now: number) => {
      frame = requestAnimationFrame(step);
      const glass = ball.current;
      const area = canvas.current;
      if (!glass || !area) return;
      const clicked = now - touchedAt < AFTER_TOUCH && wanted.current !== "calm";
      const next = clicked ? "click" : wanted.current;
      if (next !== shown || (clicked && shownAt < touchedAt)) { shown = next; shownAt = clicked ? touchedAt : now; }
      const t = quiet ? 1 : now / 1000;
      const since = quiet ? 0.6 : Math.max(0, now - shownAt) / 1000;
      const motion = motionOf(shown, t, since);
      const stirred = shown !== "calm" && (near || clicked);
      // eases in and out, so it never jumps
      much += ((stirred ? STIRRED : motion.wobble) - much) * 0.07;
      if (!quiet) {
        glass.style.borderRadius = liquidShape(t, shown === "calm" ? 0 : much);
        const px = glass.offsetWidth / 96;
        glass.style.translate = `0 ${(motion.y * px).toFixed(1)}px`;
        glass.style.rotate = `${motion.tilt.toFixed(3)}rad`;
        glass.style.scale = motion.size.toFixed(3);
      }
      glass.classList.toggle("acting", shown !== "waiting");
      const c = area.getContext("2d");
      if (!c) return;
      const sharp = Math.round(glass.offsetWidth * (window.devicePixelRatio || 1));
      if (sharp && area.width !== sharp) area.width = area.height = sharp;
      c.setTransform(area.width / 96, 0, 0, area.width / 96, area.width / 2, area.height / 2);
      c.clearRect(-48, -48, 96, 96);
      drawFace(c, shown, t, since, clicks);
    };
    frame = requestAnimationFrame(step);
    window.addEventListener("pointermove", moved);
    window.addEventListener("pointerdown", touched);
    return () => {
      window.removeEventListener("pointermove", moved);
      window.removeEventListener("pointerdown", touched);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="soma-holo-body" aria-hidden="true">
      <div ref={ball} className="soma-holo-ball" data-face={face}>
        <img src={`${import.meta.env.BASE_URL}brand/soma-hologram.svg`} width={360} height={480} alt="" />
        <canvas ref={canvas} />
        {intro && <SomaIntro onDone={() => onIntroDone?.()} />}
      </div>
    </div>
  );
}
