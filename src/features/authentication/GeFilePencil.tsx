import { useLayoutEffect, useRef, useState } from "react";

// "MY GE FILE", written in graphite pencil. Ported from GEPER Ad Studio (preview/ge-file-pencil/ge-file-pencil.js): the same
// letterforms, timing, pencil point, grain and loop (write, hold, fade, write again). Clicking the words pauses and resumes it,
// because motion that does not end by itself must be stoppable (WCAG 2.2.2). With reduced motion, or where the browser cannot
// measure a path, the finished words are shown at once and stay still.

// Cap height 100 (y 30 to 130). Monoline, round terminals. One list of strokes per letter.
const LETTERS = [
  ["M20 130 L20 30 L55 98 L90 30 L90 130"],
  ["M110 30 L138 82 L166 30", "M138 82 L138 130"],
  ["M284.75 47.86 A31 50 0 1 0 292 80 L268 80"],
  ["M362 30 L314 30 L314 130 L362 130", "M314 80 L356 80"],
  ["M472 30 L426 30 L426 130", "M426 80 L464 80"],
  ["M498 30 L498 130"],
  ["M522 30 L522 130 L568 130"],
  ["M636 30 L588 30 L588 130 L636 130", "M588 80 L630 80"],
];
const STROKES = LETTERS.flatMap((strokes, letter) => strokes.map((d) => ({ d, letter })));

const MS_PER_UNIT = 3.9;
const SPEED = 4.3;
const MIN_MS = 220;
const MAX_MS = 1400;
const STROKE_GAP_MS = 110; // pen lift inside a letter
const LETTER_GAP_MS = 170;
const HOLD_MS = 3200;
const FADE_MS = 700;
const PACE = [1, 0.94, 1.05, 0.98, 1.02, 0.92, 1.04, 0.96, 1, 1.06, 0.95]; // small fixed variation, like a hand

const ease = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

export function GeFilePencil() {
  const svg = useRef<SVGSVGElement>(null);
  const [paused, setPaused] = useState(false);

  useLayoutEffect(() => {
    const root = svg.current;
    if (!root) return;
    const paths = [...root.querySelectorAll<SVGPathElement>(".gfp-ink path")];
    const tip = root.querySelector<SVGGElement>(".gfp-tip");
    if (!tip || paused || typeof paths[0]?.getTotalLength !== "function" || reducedMotion()) return;

    let at = 0;
    const timeline = paths.map((el, i) => {
      const len = el.getTotalLength();
      const duration = (clamp(len * MS_PER_UNIT, MIN_MS, MAX_MS) * PACE[i % PACE.length]) / SPEED;
      const stroke = { el, len, start: at, duration };
      const next = STROKES[i + 1];
      at += duration + (next ? (next.letter === STROKES[i].letter ? STROKE_GAP_MS : LETTER_GAP_MS) / SPEED : 0);
      return stroke;
    });

    // styles are set through the DOM, which the content security policy allows (it forbids style attributes in markup)
    const draw = (el: SVGPathElement, len: number, done: number) => {
      el.style.strokeDasharray = `${len} ${len}`;
      el.style.strokeDashoffset = String(len * (1 - done));
      el.style.visibility = done > 0 ? "visible" : "hidden";
    };
    timeline.forEach((s) => draw(s.el, s.len, 0));

    let frame = 0;
    let timer = 0;
    let began: number | null = null;
    const step = (now: number) => {
      began ??= now;
      const t = now - began;
      let writing = false;
      for (const s of timeline) {
        const progress = clamp((t - s.start) / s.duration, 0, 1);
        draw(s.el, s.len, ease(progress));
        if (progress > 0 && progress < 1) {
          const pos = ease(progress) * s.len;
          const here = s.el.getPointAtLength(pos);
          const behind = s.el.getPointAtLength(Math.max(0, pos - 1.5));
          const angle = (Math.atan2(here.y - behind.y, here.x - behind.x) * 180) / Math.PI;
          tip.setAttribute("transform", `translate(${here.x} ${here.y}) rotate(${angle})`);
          writing = true;
        }
      }
      tip.style.opacity = writing ? "1" : "0";
      if (t < at) {
        frame = requestAnimationFrame(step);
        return;
      }
      timer = window.setTimeout(() => {
        root.classList.add("gfp-fading");
        timer = window.setTimeout(() => {
          timeline.forEach((s) => draw(s.el, s.len, 0));
          root.classList.remove("gfp-fading");
          began = null;
          frame = requestAnimationFrame(step);
        }, FADE_MS);
      }, HOLD_MS);
    };
    frame = requestAnimationFrame(step);
    // stopping leaves the words complete
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      root.classList.remove("gfp-fading");
      timeline.forEach((s) => draw(s.el, s.len, 1));
      tip.style.opacity = "0";
    };
  }, [paused]);

  return (
    <div className="gfp-box">
      <svg ref={svg} className="gfp" viewBox="0 0 656 160" role="img" aria-label="MY GE FILE" focusable="false">
        <defs>
          {/* slight edge roughness, then a grain mask, so the line reads as graphite on paper */}
          <filter id="gfp-graphite" filterUnits="userSpaceOnUse" x="0" y="0" width="656" height="160">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.2" xChannelSelector="R" yChannelSelector="G" result="rough" />
            <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  3.2 0 0 0 -0.35" result="grain" />
            <feComposite in="rough" in2="grain" operator="in" />
          </filter>
        </defs>
        <g className="gfp-ink" filter="url(#gfp-graphite)" fill="none" stroke="#777" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
          {STROKES.map((s) => <path key={s.d} d={s.d} />)}
        </g>
        <g className="gfp-tip">
          <ellipse rx="2.1" ry="1.4" fill="#555" />
        </g>
      </svg>
      {!reducedMotion() && (
        <button type="button" className="gfp-toggle" aria-label={paused ? "Play animation" : "Pause animation"} title={paused ? "Play animation" : "Pause animation"} onClick={() => setPaused(!paused)} />
      )}
    </div>
  );
}
