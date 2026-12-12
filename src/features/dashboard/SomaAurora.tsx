import { useEffect, useRef } from "react";

const W = 340, H = 200; // drawn small and stretched: soft light needs no more, and it stays cheap
const RIBBONS: Array<[number, string]> = [[70, "rgba(56,224,192,"], [100, "rgba(150,120,255,"], [130, "rgba(56,150,255,"]];

/** The calm studio behind the virtual assistant: slow ribbons of teal and violet light over a dark sky, with a soft glow below. */
export function SomaAurora() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const area = canvas.current;
    const c = area?.getContext?.("2d");
    if (!area || !c) return;
    let seed = 3;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const stars = Array.from({ length: 70 }, () => ({ x: rnd() * W, y: rnd() * H * 0.7, r: rnd() * 1.2 + 0.3, p: rnd() * 6.28 }));
    const draw = (t: number) => {
      c.globalCompositeOperation = "source-over";
      c.fillStyle = "#07101f"; c.fillRect(0, 0, W, H);
      c.globalCompositeOperation = "lighter";
      RIBBONS.forEach(([base, colour], k) => {
        for (let x = 0; x < W; x += 2) {
          const y = base * 0.6 + Math.sin(x * 0.018 + t * 0.5 + k * 2) * 18 + Math.sin(x * 0.045 - t * 0.7 + k) * 7;
          const g = c.createLinearGradient(0, y - 8, 0, y + 48);
          g.addColorStop(0, `${colour}0)`); g.addColorStop(0.25, `${colour}.5)`); g.addColorStop(1, `${colour}0)`);
          c.fillStyle = g; c.fillRect(x, y - 8, 2, 56);
        }
      });
      c.globalCompositeOperation = "source-over";
      for (const s of stars) { c.globalAlpha = 0.4 + 0.4 * Math.sin(t * 1.5 + s.p); c.fillStyle = "#fff"; c.fillRect(s.x, s.y, s.r, s.r); }
      c.globalAlpha = 1;
      const glow = c.createRadialGradient(W / 2, H - 10, 10, W / 2, H - 10, 120);
      glow.addColorStop(0, "rgba(120,230,255,.25)"); glow.addColorStop(1, "rgba(120,230,255,0)");
      c.fillStyle = glow; c.fillRect(0, 0, W, H);
    };
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { draw(2); return; }
    let frame = 0, last = 0;
    const step = (now: number) => {
      frame = requestAnimationFrame(step);
      if (now - last < 33) return; // about 30 frames a second is plenty for slow light
      last = now;
      draw(now / 1000);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, []);
  return <canvas ref={canvas} className="soma-aurora" width={W} height={H} aria-hidden="true" />;
}
