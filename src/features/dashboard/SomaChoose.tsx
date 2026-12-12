import { useEffect, useRef } from "react";
import type { Character } from "../../services/soma-voice";

const SIDES = [
  { who: "ved" as const, name: "VED", label: "Ved (male)", at: 0.3, soft: "#38b6ff", bright: "#7fd3ff" },
  { who: "ira" as const, name: "IRA", label: "Ira (female)", at: 0.7, soft: "#9a86f0", bright: "#d6cbff" },
];
const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/**
 * Ved or Ira, once. Letters of the gene (A, T, G, C) swirl as a cloud, and spell the name of the one the patient points at.
 * When one is chosen its name glows and the other scatters. The two real buttons sit over the picture, so the keyboard
 * and screen readers work, and so does a browser that cannot draw it.
 */
export function SomaChoose({ onChoose }: { onChoose: (who: Character) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef({ hover: -1, chosen: -1, burst: 0, form: [0.8, 0.8] });
  const pick = (index: number) => {
    const s = state.current;
    if (s.chosen >= 0) return;
    // a moment to see the name light up, unless there is no picture to see
    if (!canvas.current?.getContext?.("2d")) { onChoose(SIDES[index]!.who); return; }
    s.chosen = index; s.burst = performance.now();
    setTimeout(() => onChoose(SIDES[index]!.who), 750);
  };

  useEffect(() => {
    const area = canvas.current;
    const c = area?.getContext?.("2d");
    if (!area || !c) return;
    let seed = 5;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const off = document.createElement("canvas");
    off.width = 140; off.height = 50;
    const o = off.getContext("2d");
    if (!o) return;
    const clouds = SIDES.map((side) => {
      o.clearRect(0, 0, 140, 50);
      o.fillStyle = "#fff"; o.font = "bold 38px sans-serif"; o.textAlign = "center"; o.textBaseline = "middle";
      o.fillText(side.name, 70, 27);
      const data = o.getImageData(0, 0, 140, 50).data;
      const out: Array<{ tx: number; ty: number; l: string; ox: number; oy: number; rad: number; ang: number; dist: number }> = [];
      for (let y = 0; y < 50; y += 2) for (let x = 0; x < 140; x += 2) {
        if ((data[(y * 140 + x) * 4 + 3] ?? 0) > 140) out.push({ tx: (x - 70) * 1.3, ty: (y - 25) * 1.3, l: "ATGC"[Math.floor(rnd() * 4)]!, ox: rnd() * 6.283, oy: rnd() * 6.283, rad: 10 + rnd() * 28, ang: rnd() * 6.283, dist: 60 + rnd() * 70 });
      }
      return out;
    });
    let frame = 0;
    const step = (now: number) => {
      frame = requestAnimationFrame(step);
      const w = area.offsetWidth, h = area.offsetHeight, ratio = window.devicePixelRatio || 1;
      if (!w || !h) return;
      if (area.width !== Math.round(w * ratio)) { area.width = Math.round(w * ratio); area.height = Math.round(h * ratio); }
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      c.clearRect(0, 0, w, h);
      c.textAlign = "center"; c.textBaseline = "middle";
      const s = state.current;
      const t = now / 1000;
      SIDES.forEach((side, i) => {
        const goal = s.chosen >= 0 ? (s.chosen === i ? 1 : 0) : s.hover === i ? 1 : 0.8;
        s.form[i] = s.form[i]! + (goal - s.form[i]!) * 0.07;
        const f = smooth(s.form[i]!);
        const lost = s.chosen >= 0 && s.chosen !== i;
        const burst = s.chosen === i ? Math.max(0, 1 - (now - s.burst) / 700) : 0;
        const cx = w * side.at, cy = h * 0.45;
        for (const p of clouds[i]!) {
          const dx = cx + Math.cos(t * 0.7 + p.ox) * p.rad * 1.4, dy = cy + Math.sin(t * 0.55 + p.oy) * p.rad * 0.8;
          let x = dx + (cx + p.tx - dx) * f, y = dy + (cy + p.ty - dy) * f;
          x += Math.cos(p.ang) * burst * p.dist * 0.4; y += Math.sin(p.ang) * burst * p.dist * 0.4;
          c.globalAlpha = lost ? 0.1 : 0.35 + 0.65 * f;
          c.fillStyle = f > 0.8 ? side.bright : side.soft;
          c.font = `500 ${(6 + f * 3.5).toFixed(1)}px monospace`;
          c.fillText(p.l, x, y);
        }
      });
      c.globalAlpha = 1;
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className="soma-letters" role="group" aria-label="Choose your assistant">
      <canvas ref={canvas} aria-hidden="true" />
      {SIDES.map((side, i) => (
        <button key={side.who} type="button" className={`soma-letters-pick ${side.who}`}
          onClick={() => pick(i)} onPointerEnter={() => { state.current.hover = i; }} onPointerLeave={() => { state.current.hover = -1; }}
          onFocus={() => { state.current.hover = i; }} onBlur={() => { state.current.hover = -1; }}>
          <span>{side.label}</span>
        </button>
      ))}
    </div>
  );
}
