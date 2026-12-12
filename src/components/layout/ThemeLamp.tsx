import { useState } from "react";
import { setTheme, useTheme } from "../../utils/soma-settings";

/** A small lamp on a pull-cord: tug the cord and the lamp goes off (dark mode) or on (light mode). */
export function ThemeLamp() {
  const dark = useTheme() === "dark";
  const [tug, setTug] = useState(false);
  const pull = () => { setTug(true); setTimeout(() => setTug(false), 1400); setTheme(dark ? "light" : "dark"); };
  return (
    <button type="button" className={`theme-lamp${tug ? " tug" : ""}`} aria-pressed={dark} aria-label="Dark mode" title={dark ? "Pull to switch the light on" : "Pull to switch the light off"} onClick={pull}>
      <span className="lamp-body"><span className="lamp-shade" /><span className="lamp-cord" /><span className="lamp-knob" /></span>
    </button>
  );
}
