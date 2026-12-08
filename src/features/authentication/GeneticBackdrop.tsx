import { useLayoutEffect, useRef } from "react";

// The sign-in screen's background: short runs of A, T, G and C scattered around the edges of an ivory page, fading
// slowly. Decorative only: they are not anyone's sequence, are hidden from assistive technology and take no clicks.
// A run that would touch the wordmark, the tagline, the card or another run is not shown, at any screen size.

const BASES = "ATGC";
// Where each run sits, as a percentage of the page: down both sides, then along the top and bottom.
const PLACES: Array<[number, number]> = [
  [2, 4], [9, 11], [1, 20], [13, 24], [5, 33], [2, 46], [11, 52], [3, 60], [14, 67], [6, 74], [1, 86], [12, 90], [4, 98],
  [98, 3], [89, 10], [99, 21], [86, 27], [94, 36], [98, 47], [88, 54], [97, 62], [85, 69], [93, 77], [99, 87], [87, 93], [95, 99],
  [18, 3], [29, 7], [40, 2], [52, 5], [63, 1], [74, 6], [22, 15], [78, 17],
  [20, 97], [31, 92], [43, 99], [55, 94], [66, 98], [77, 91], [24, 83], [76, 82],
];

// A fixed pattern, so the page looks the same on every visit.
function run(index: number): string {
  let state = (index + 7) * 2654435761;
  const next = () => (state = (Math.imul(state, 48271) + 11) >>> 0) >>> 13;
  const lines = 1 + (index % 3);
  const length = 4 + (index % 4);
  return Array.from({ length: lines }, () => Array.from({ length }, () => BASES[next() % 4]).join("")).join("\n");
}

const CLEAR = 18; // space kept around the content, in pixels
const CONTENT = ".login-brand > *, .auth-card";

export function GeneticBackdrop() {
  const root = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const backdrop = root.current;
    const page = backdrop?.parentElement;
    if (!backdrop || !page) return;
    // placed through the DOM, which the content security policy allows; each run stays inside the page at either edge
    backdrop.querySelectorAll<HTMLElement>("span").forEach((el, i) => {
      const [x, y] = PLACES[i];
      el.style.left = `${x}%`;
      el.style.top = `${y}%`;
      el.style.translate = `-${x}% -${y}%`;
    });
    const clear = () => {
      // what is taken: the content, then each run that is shown, so runs do not sit on one another either
      const taken = [...page.querySelectorAll(CONTENT)].map((el) => ({ box: el.getBoundingClientRect(), space: CLEAR }));
      for (const el of backdrop.querySelectorAll<HTMLElement>("span")) {
        const r = el.getBoundingClientRect();
        const touches = taken.some(({ box, space }) => r.left < box.right + space && r.right > box.left - space && r.top < box.bottom + space && r.bottom > box.top - space);
        el.style.visibility = touches ? "hidden" : "";
        if (!touches) taken.push({ box: r, space: 6 });
      }
    };
    clear();
    if (typeof ResizeObserver !== "function") return;
    // the card grows with messages and choices, and the page changes with the window
    const watch = new ResizeObserver(clear);
    watch.observe(page);
    page.querySelectorAll(CONTENT).forEach((el) => watch.observe(el));
    return () => watch.disconnect();
  }, []);

  return (
    <div ref={root} className="gencode" aria-hidden="true">
      {PLACES.map(([x, y], i) => (
        // drawn by the style sheet from this attribute: it is decoration, not text to be read, selected or checked as text
        <span key={`${x}-${y}`} data-run={run(i)} />
      ))}
    </div>
  );
}
