// The sign-in screen's background: translucent ribbons at the edges and a helix leaning in from the top right and under the card. Decorative only
// (hidden from assistive technology, never takes a click), drawn in SVG, and still: nothing here moves or is filtered.

const PERIOD = 360;
const x = (y: number, phase: number) => 100 + 78 * Math.sin((y / PERIOD) * 2 * Math.PI + phase);
const strand = (phase: number) =>
  Array.from({ length: 101 }, (_, i) => `${i ? "L" : "M"}${x(i * 10, phase).toFixed(1)} ${i * 10}`).join("");
const RUNGS = Array.from({ length: 28 }, (_, i) => i * 36 + 12)
  .filter((y) => Math.abs(x(y, 0) - x(y, Math.PI)) > 36)
  .map((y) => `M${x(y, 0).toFixed(1)} ${y}L${x(y, Math.PI).toFixed(1)} ${y}`)
  .join("");

export function LoginBackdrop() {
  return (
    <div className="backdrop" aria-hidden="true">
      <svg width="0" height="0" focusable="false">
        <defs>
          <linearGradient id="ice-a" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#e2cfa8" stopOpacity=".8" />
            <stop offset="1" stopColor="#f3ead8" stopOpacity=".25" />
          </linearGradient>
          <linearGradient id="ice-b" x1="1" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor="#c9ae7c" stopOpacity=".5" />
            <stop offset="1" stopColor="#e9dcc0" stopOpacity=".3" />
          </linearGradient>
          <linearGradient id="ice-c" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#ecdfc4" stopOpacity=".75" />
            <stop offset="1" stopColor="#d6bf92" stopOpacity=".35" />
          </linearGradient>
        </defs>
      </svg>

      {/* upper left: three ribbons that cross, each a band with its own lit edge */}
      <svg className="ribbon ribbon-top" viewBox="0 0 700 360" preserveAspectRatio="none" focusable="false">
        <path fill="url(#ice-a)" d="M0 0H430C330 20 270 90 200 150C130 212 62 214 0 250Z" />
        <path fill="url(#ice-c)" d="M0 150C90 190 170 150 250 100S450 8 700 0H590C450 40 380 110 290 170S100 270 0 244Z" />
        <path fill="url(#ice-b)" d="M0 330C60 236 130 232 220 180S380 54 560 28C430 90 360 190 250 232S80 270 0 360Z" />
        <path className="ribbon-light" d="M0 250C62 214 130 212 200 150S330 20 430 0M0 150C90 190 170 150 250 100S450 8 700 0M0 330C60 236 130 232 220 180S380 54 560 28" />
      </svg>

      {/* lower left, flowing on along the bottom */}
      <svg className="ribbon ribbon-bottom" viewBox="0 0 1440 360" preserveAspectRatio="none" focusable="false">
        <path fill="url(#ice-a)" d="M0 30C130 60 200 220 380 272S720 292 920 322S1260 338 1440 300V360H0Z" />
        <path fill="url(#ice-c)" d="M0 130C150 96 260 220 420 286S760 354 1060 314S1330 282 1440 306V340C1260 322 1130 352 900 358S520 344 360 308S120 190 0 214Z" />
        <path fill="url(#ice-b)" d="M0 220C150 214 230 320 440 338S820 316 1000 342L1060 360H0Z" />
        <path className="ribbon-light" d="M0 30C130 60 200 220 380 272S720 292 920 322S1260 338 1440 300M0 130C150 96 260 220 420 286S760 354 1060 314S1330 282 1440 306M0 220C150 214 230 320 440 338S820 316 1000 342" />
      </svg>

      <svg className="ribbon ribbon-corner" viewBox="0 0 600 420" preserveAspectRatio="none" focusable="false">
        <path fill="url(#ice-c)" d="M600 0C530 100 566 220 450 296S190 346 0 420H210C320 374 500 380 600 270Z" />
        <path fill="url(#ice-a)" d="M600 130C530 208 500 322 330 356S130 380 60 420H600Z" />
        <path fill="url(#ice-b)" d="M600 244C528 262 478 380 300 392C220 398 180 412 120 420H600Z" />
        <path className="ribbon-light" d="M600 0C530 100 566 220 450 296S190 346 0 420M600 130C530 208 500 322 330 356S130 380 60 420M600 244C528 262 478 380 300 392C220 398 180 412 120 420" />
      </svg>

      <svg className="helix" viewBox="0 0 200 1000" preserveAspectRatio="xMidYMid slice" focusable="false">
        <path className="helix-rungs" d={RUNGS} />
        {[0, Math.PI].map((phase) => (
          <g key={phase}>
            <path className="helix-strand" d={strand(phase)} />
            <path className="helix-light" d={strand(phase)} />
          </g>
        ))}
      </svg>
    </div>
  );
}
