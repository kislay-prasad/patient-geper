import { STROKES } from "../../features/authentication/GeFilePencil";

/** The pencil-written "MY GE FILE", already finished: the same letterforms as the sign-in screen, without the writing. */
export function Wordmark() {
  return (
    <svg className="wordmark" viewBox="0 0 790 180" role="img" aria-label="MY GE FILE" focusable="false">
      <g transform="translate(34 4) skewX(-9)" fill="none" stroke="#1d2027" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round">
        {STROKES.map((s) => <path key={s.d} d={s.d} />)}
      </g>
      <path d="M56 164C210 150 430 146 652 154" fill="none" stroke="#d9a53a" strokeWidth="8" strokeLinecap="round" />
      <path d="M694 108l8-30 58-58 22 22-58 58zM744 36l22 22M702 78l22 22" fill="none" stroke="#1d2027" strokeWidth="8" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
