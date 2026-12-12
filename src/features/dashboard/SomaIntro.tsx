import { useEffect, useRef } from "react";

const LENGTH = 2.7; // seconds
const COLOUR: Record<string, string> = { A: "#38b6ff", T: "#7fd3ff", G: "#5ff0c8", C: "#b9a6ff" };
const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const between = (t: number, a: number, b: number) => smooth((t - a) / (b - a));

/** The letters of the gene, A, T, G and C, rain down inside the glass, fly into place as the spinning gene, and fade into the logo. */
export function SomaIntro({ onDone }: { onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const area = canvas.current;
    // it is short, gentle and never flashes, so it plays whatever the motion setting
    if (!area || !("CanvasRenderingContext2D" in window)) { onDone(); return; }
    const c = area.getContext("2d");
    if (!c) { onDone(); return; }
    // the same letters every time, so it looks the same each time
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const letters = Array.from({ length: 46 }, () => ({ x: 8 + rnd() * 80, y0: -10 - rnd() * 60, s: rnd(), k: rnd() < 0.5 ? 0 : 1, l: "ATGC"[Math.floor(rnd() * 4)]!, dl: rnd() * 0.5, speed: 22 + rnd() * 22 }));
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = (now - start) / 1000;
      const sharp = Math.round(area.offsetWidth * (window.devicePixelRatio || 1));
      if (sharp && area.width !== sharp) area.width = area.height = sharp;
      c.setTransform(area.width / 96, 0, 0, area.width / 96, 0, 0);
      c.clearRect(0, 0, 96, 96);
      c.textAlign = "center"; c.textBaseline = "middle";
      const out = 1 - between(t, 2.1, LENGTH);
      for (const p of letters) {
        const arrive = between(t, 0.9 + p.dl, 1.8 + p.dl * 0.5);
        const turn = t * 2.2 + p.s * 7.5 + p.k * Math.PI;
        const depth = Math.cos(turn);
        const tx = 48 + Math.sin(turn) * 8, ty = 48 + (p.s - 0.5) * 40;
        const fy = ((p.y0 + t * p.speed) % 112) - 8;
        const x = p.x + (tx - p.x) * arrive, y = fy + (ty - fy) * arrive;
        c.globalAlpha = (0.35 + 0.55 * (arrive > 0 ? 0.5 + 0.5 * depth : 1)) * Math.min(1, t * 3 + 0.1) * out;
        c.fillStyle = COLOUR[p.l]!;
        c.font = `500 ${(4.5 + arrive * 2 + depth * arrive).toFixed(1)}px monospace`;
        c.fillText(p.l, x, y);
      }
      c.globalAlpha = 1;
      if (t >= LENGTH) { onDone(); return; }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <canvas ref={canvas} className="soma-intro" aria-hidden="true" />;
}
