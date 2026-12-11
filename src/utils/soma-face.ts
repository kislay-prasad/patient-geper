// What SOMA's two dots do for each thing it is doing. The ball draws these over its usual circling dots.
import type { LineKey } from "./soma-words";

export type Face =
  | "waiting" | "listening" | "thinking" | "report" | "navigate" | "booking" | "booked" | "tests" | "goodbye"
  | "interrupt" | "click" | "happy" | "stop" | "sorry" | "confused" | "sleepy" | "calm"
  | "phone" | "clock" | "doctor" | "download" | "language" | "thanks" | "morning" | "night" | "trouble" | "celebrate";

const FACES: Partial<Record<Face, LineKey[]>> = {
  // danger and health worries: no cartoon, the dots keep still
  calm: ["emergency", "advice"],
  report: ["report", "askSummary", "hereSummary", "askDetails", "summaryDeclined", "summaryEnd", "noSummary", "notReady", "recallDraft", "recallBooked", "recallNone"],
  navigate: ["goingTo", "menu"],
  booking: ["askDate", "badDate", "notThatDay", "askChange", "confirm", "changeBooking", "noBooking", "helpBooking"],
  doctor: ["askDoctor", "stillDoctor"],
  clock: ["askTime", "whoIsFree", "notFree", "noTimes", "freeThen", "hours"],
  phone: ["askPhone", "askOldPhone", "askPhoneMore", "changePhone"],
  celebrate: ["booked"],
  tests: ["tests", "noTests"],
  goodbye: ["bye"],
  stop: ["cancelled"],
  sorry: ["sorry", "sorryToHear", "tooManyBookings"],
  trouble: ["checkFailed", "summaryFailed", "bookingFailed"],
  confused: ["other", "askDoctorAgain", "askDateAgain", "askTimeAgain", "askPhoneAgain"],
  happy: ["chatGreeting", "awake", "canHelp", "imWell", "glad", "whoAmI"],
  thanks: ["thanks"],
  language: ["speakEnglish", "speakHindi"],
};

/** The face that goes with one of SOMA's set sentences. */
export const faceFor = (key: LineKey): Face => (Object.keys(FACES) as Face[]).find((face) => FACES[face]!.includes(key)) ?? "waiting";

/** How the whole ball moves with a face: down in pixels of a 96-wide ball, tilt in radians, size, and how much its edge wobbles (% of width). */
export function motionOf(face: Face, t: number, since: number): { y: number; tilt: number; size: number; wobble: number } {
  const still = { y: 0, tilt: 0, size: 1, wobble: 3 };
  switch (face) {
    case "calm": return { ...still, wobble: 0 };
    case "listening": return { ...still, wobble: 4 + 9 * Math.abs(Math.sin(t * 7) * Math.sin(t * 2.3)) };
    case "interrupt": return { ...still, tilt: -0.12, size: 1 + 0.08 * Math.exp(-since * 4) };
    case "click": return since < 1 ? { ...still, y: -Math.abs(Math.sin(since * 9)) * 13 * (1 - since), wobble: 3 + 12 * (1 - since) } : still;
    case "stop": return { ...still, y: since % 2 > 0.5 && since % 2 < 1.2 ? Math.sin(((since % 2) - 0.5) * Math.PI * 2.85) * 6 : 0 };
    case "sorry": return { ...still, y: 4, size: 0.95 };
    case "confused": return { ...still, tilt: 0.2 };
    case "sleepy": return { ...still, y: 3 + Math.sin(t * 0.9) * 3, tilt: 0.08 * Math.sin(t * 0.9) };
    case "celebrate": return since < 3.5 ? { ...still, y: -Math.abs(Math.sin(t * 6)) * 6 } : still;
    case "goodbye": return { ...still, size: 1 - Math.max(0, since - 1) * 0.4 };
    default: return still;
  }
}

const A = "#5cc4ff"; // the left dot
const B = "#b4c0ff"; // the right one
const LIGHT = "#8fe6ff";
const WHITE = "#e8f6ff";
const GOLD = "#ffd66b";
const PINK = "#ff7fb0";
const INK = "#0a2150";
const ROUND = Math.PI * 2;

/**
 * Draws one moment of a face on a 96 by 96 field with (0, 0) in the middle. `t`: seconds on the clock, `since`: seconds
 * this face has been showing, `clicks`: how often the ball has been clicked, so each click gets the next face.
 */
export function drawFace(x: CanvasRenderingContext2D, face: Face, t: number, since: number, clicks = 0): void {
  const dot = (px: number, py: number, r: number, colour: string, squash = 1) => {
    x.fillStyle = colour; x.shadowColor = colour; x.shadowBlur = 9;
    x.beginPath(); x.ellipse(px, py, r, r * squash, 0, 0, ROUND); x.fill();
    x.shadowBlur = 0;
  };
  const eyes = (dx: number, dy: number, r: number, squash = 1) => { dot(dx - 15, dy, r, A, squash); dot(dx + 15, dy, r, B, squash); };
  const stroke = (colour: string, width: number, path: () => void) => {
    x.strokeStyle = colour; x.lineWidth = width; x.lineCap = "round"; x.lineJoin = "round";
    x.beginPath(); path(); x.stroke();
  };
  const closed = (px: number, py: number, colour: string) => stroke(colour, 4.5, () => x.arc(px, py, 8, Math.PI * 1.1, Math.PI * 1.9));
  const smile = (py: number, r: number) => stroke(LIGHT, 4, () => x.arc(0, py, r, Math.PI * 0.18, Math.PI * 0.82));
  const mouth = (py: number, wide: number, tall: number) => stroke(LIGHT, 3.5, () => x.ellipse(0, py, wide, tall, 0, 0, ROUND));
  const text = (s: string, px: number, py: number, size: number, colour: string) => {
    x.fillStyle = colour; x.font = `500 ${size}px sans-serif`; x.textAlign = "center"; x.fillText(s, px, py);
  };
  const blink = t % 3.4 < 0.14 ? 0.15 : 1;
  const happy = () => { closed(-15, -4, A); closed(15, -4, B); smile(5, 15); };
  const wink = () => { dot(-15, -6, 8.5, A); closed(15, -4, B); smile(5, 13); };

  switch (face) {
    case "listening": {
      const loud = Math.abs(Math.sin(t * 7) * Math.sin(t * 2.3));
      eyes(0, -4, 9 + loud * 5);
      stroke(LIGHT, 3, () => {
        for (let i = -18; i <= 18; i += 9) {
          const h = 2 + loud * 9 * Math.abs(Math.cos(i + t * 9));
          x.moveTo(i, 22 - h / 1.4); x.lineTo(i, 22 + h / 1.4);
        }
      });
      break;
    }
    case "thinking": {
      const a = t * 7;
      dot(Math.cos(a) * 18, Math.sin(a) * 18, 8, A);
      dot(-Math.cos(a) * 18, -Math.sin(a) * 18, 8, B);
      for (let i = 1; i < 6; i++) dot(Math.cos(a - i * 0.28) * 18, Math.sin(a - i * 0.28) * 18, 5 - i * 0.7, `rgba(92,196,255,${0.5 - i * 0.08})`);
      break;
    }
    case "report": { // reading an open book, with a page turning now and then
      eyes(Math.sin(t * 2.4) * 5, -14, 7.5, blink);
      x.fillStyle = "#e8f6ff";
      x.beginPath(); x.moveTo(0, 7); x.quadraticCurveTo(-13, 0, -27, 6); x.lineTo(-27, 27); x.quadraticCurveTo(-13, 21, 0, 29);
      x.quadraticCurveTo(13, 21, 27, 27); x.lineTo(27, 6); x.quadraticCurveTo(13, 0, 0, 7); x.fill();
      stroke("#3b7fc4", 1.4, () => {
        x.moveTo(0, 8); x.lineTo(0, 28);
        for (let i = 0; i < 3; i++) { x.moveTo(-22, 12 + i * 5); x.lineTo(-6, 12 + i * 5); x.moveTo(6, 12 + i * 5); x.lineTo(22, 12 + i * 5); }
      });
      const turn = (t * 0.7) % 1;
      if (turn < 0.35) {
        const edge = 26 * (1 - turn * 5.7);
        x.fillStyle = "rgba(180,220,255,.9)";
        x.beginPath(); x.moveTo(0, 8); x.quadraticCurveTo(edge, -1, edge, 8); x.lineTo(edge, 26); x.lineTo(0, 28); x.fill();
      }
      break;
    }
    case "navigate": { // looks both ways while the compass swings, then dashes off
      const p = since % 3;
      const away = p > 1.9 ? ((p - 1.9) / 1.1) ** 2 * 80 : 0;
      eyes(p < 0.7 ? -9 : p < 1.4 ? 9 : away, -13, 8);
      if (away > 6) stroke("rgba(143,230,255,.6)", 3, () => { for (let i = -1; i < 2; i++) { x.moveTo(away - 32, -13 + i * 7); x.lineTo(away - 48, -13 + i * 7); } });
      x.save(); x.translate(0, 17);
      stroke(LIGHT, 2, () => x.arc(0, 0, 15, 0, ROUND));
      x.rotate(p < 1.4 ? Math.sin(t * 9) * 1.2 : Math.PI / 2);
      x.fillStyle = "#ff7f8f"; x.beginPath(); x.moveTo(0, -12); x.lineTo(4, 0); x.lineTo(-4, 0); x.fill();
      x.fillStyle = "#e8f6ff"; x.beginPath(); x.moveTo(0, 12); x.lineTo(4, 0); x.lineTo(-4, 0); x.fill();
      x.restore();
      break;
    }
    case "booking": { // watching a calendar flip
      eyes(Math.sin(t * 3) * 2, -15, 7.5, blink);
      x.fillStyle = "#e8f6ff"; x.fillRect(-18, 3, 36, 28);
      x.fillStyle = "#38b6ff"; x.fillRect(-18, 3, 36, 8);
      const flip = (t * 1.2) % 1;
      text(String(11 + (Math.floor(t * 1.2) % 18)), 0, 27, 15, "#0a2150");
      if (flip < 0.3) { x.fillStyle = "rgba(180,220,255,.85)"; x.fillRect(-18, 11, 36, 20 * (1 - flip / 0.3)); }
      break;
    }
    case "booked": {
      closed(-15, -8, A); closed(15, -8, B); smile(2, 13);
      const grown = Math.min(1, since * 3);
      dot(27, -27, 11 * grown, "#4fd68a");
      if (grown === 1) stroke("#06351b", 3, () => { x.moveTo(22, -27); x.lineTo(26, -23); x.lineTo(32, -31); });
      break;
    }
    case "tests": { // peering through a magnifying glass
      const at = Math.sin(t * 1.8) * 15;
      dot(-15, -6, 7, A, blink); dot(15, -6, 7, B, blink);
      if (Math.abs(at - 15) < 12) dot(15, -6, 12, B);
      else if (Math.abs(at + 15) < 12) dot(-15, -6, 12, A);
      stroke("#e8f6ff", 3.5, () => x.arc(at, -6, 15, 0, ROUND));
      stroke("#e8f6ff", 5, () => { x.moveTo(at + 11, 5); x.lineTo(at + 21, 17); });
      break;
    }
    case "goodbye":
      if (since < 1) { wink(); x.save(); x.translate(28, 22); x.rotate(Math.sin(t * 12) * 0.5); dot(0, -5, 6, LIGHT); x.restore(); }
      else eyes(0, 0, 9 * Math.max(0, 1 - (since - 1) * 2.5));
      break;
    case "interrupt":
      eyes(0, -6, 8 + 6 * Math.min(1, since * 6)); mouth(19, 5, 6); text("!", 34, -18, 22, "#ffd66b");
      break;
    case "click": // surprised, then happy, winking or laughing in turn
      if (since < 0.35) { eyes(0, -8, 14); mouth(18, 6, 8); }
      else if (clicks % 3 === 1) happy();
      else if (clicks % 3 === 2) wink();
      else {
        stroke(A, 4.5, () => { x.moveTo(-22, -13); x.lineTo(-10, -6); x.lineTo(-22, 1); });
        stroke(B, 4.5, () => { x.moveTo(22, -13); x.lineTo(10, -6); x.lineTo(22, 1); });
        x.fillStyle = LIGHT; x.beginPath(); x.ellipse(0, 9, 15, 11 + Math.abs(Math.sin(t * 14)) * 6, 0, 0, Math.PI); x.fill();
      }
      break;
    case "happy": happy(); break;
    case "stop":
      eyes(0, -4, 9, since % 2 > 0.5 && since % 2 < 1.2 ? 0.3 : 1); smile(4, 10);
      break;
    case "sorry": {
      eyes(0, 2 + Math.sin(t * 2), 8, 0.75);
      stroke(A, 3, () => { x.moveTo(-25, -9); x.lineTo(-8, -16); });
      stroke(B, 3, () => { x.moveTo(25, -9); x.lineTo(8, -16); });
      stroke(LIGHT, 3.5, () => x.arc(0, 29, 11, Math.PI * 1.2, Math.PI * 1.8));
      const tear = (t * 0.7) % 1;
      dot(-19, 12 + tear * 18, 3 * (1 - tear), LIGHT);
      break;
    }
    case "confused":
      dot(-15, 3, 7, A); dot(15, -11, 11, B);
      stroke(LIGHT, 3.5, () => { x.moveTo(-10, 23); x.quadraticCurveTo(-4, 17, 2, 22); x.quadraticCurveTo(7, 26, 11, 21); });
      text("?", 34, -17 + Math.sin(t * 4) * 3, 20, "#ffd66b");
      break;
    case "sleepy": {
      for (const [px, colour] of [[-15, A], [15, B]] as const) stroke(colour, 4.5, () => x.arc(px, -6, 8, Math.PI * 0.12, Math.PI * 0.88));
      const z = (t * 0.45) % 1;
      text("z", 22 + z * 14, -10 - z * 24, 11 + z * 9, `rgba(223,246,255,${1 - z})`);
      break;
    }
    case "calm": eyes(0, 0, 9.5); break;
    case "phone": { // a telephone that rings
      eyes(0, -14, 8, blink);
      const ringing = t % 1.8 < 0.9;
      x.save(); x.translate(0, 17); x.rotate(ringing ? Math.sin(t * 40) * 0.18 : 0);
      x.fillStyle = WHITE; x.fillRect(-9, -15, 18, 30);
      x.fillStyle = INK; x.fillRect(-6, -11, 12, 19);
      dot(0, 11, 1.8, INK);
      x.restore();
      if (ringing) stroke(LIGHT, 2, () => { x.moveTo(-16, 9); x.quadraticCurveTo(-21, 16, -16, 23); x.moveTo(16, 9); x.quadraticCurveTo(21, 16, 16, 23); });
      break;
    }
    case "clock": { // watching the hands go round
      const a = t * 2.5;
      eyes(Math.cos(a) * 3, -15 + Math.sin(a) * 2, 7.5);
      dot(0, 16, 16, WHITE);
      stroke(INK, 2.5, () => {
        x.moveTo(0, 16); x.lineTo(Math.sin(a) * 11, 16 - Math.cos(a) * 11);
        x.moveTo(0, 16); x.lineTo(Math.sin(a / 6) * 7, 16 - Math.cos(a / 6) * 7);
      });
      break;
    }
    case "doctor": // a stethoscope
      eyes(Math.sin(t * 2) * 6, -13, 8, blink);
      stroke(WHITE, 3, () => { x.moveTo(-17, 3); x.bezierCurveTo(-17, 24, 3, 24, 3, 5); x.moveTo(-7, 20); x.bezierCurveTo(-7, 37, 19, 35, 19, 22); });
      dot(19, 17, 6, LIGHT); dot(19, 17, 2.5, INK);
      break;
    case "download": { // an arrow dropping into a tray
      const fall = (t * 0.9) % 1;
      eyes(0, -17 + fall * 4, 7.5);
      stroke(LIGHT, 5, () => { x.moveTo(0, -1 + fall * 7); x.lineTo(0, 14 + fall * 7); x.moveTo(-8, 7 + fall * 7); x.lineTo(0, 15 + fall * 7); x.lineTo(8, 7 + fall * 7); });
      stroke(WHITE, 4, () => { x.moveTo(-18, 24); x.lineTo(-18, 31); x.lineTo(18, 31); x.lineTo(18, 24); });
      break;
    }
    case "language": { // a card turning from English to Hindi and back
      eyes(0, -13, 8, blink);
      x.save(); x.translate(0, 17); x.scale(Math.max(0.05, Math.abs(Math.cos(((t * 0.6) % 1) * Math.PI))), 1);
      x.fillStyle = WHITE; x.fillRect(-17, -13, 34, 26);
      text(Math.floor(t * 0.6 + 0.5) % 2 ? "अ" : "A", 0, 7, 19, INK);
      x.restore();
      break;
    }
    case "thanks": // pleased, with hearts floating up
      closed(-15, -6, A); closed(15, -6, B); smile(4, 14);
      for (let i = 0; i < 3; i++) {
        const up = (t * 0.55 + i / 3) % 1;
        const px = -26 + i * 26 + Math.sin(up * 8) * 4;
        const py = 24 - up * 58;
        const s = 5 + (i % 2) * 2;
        x.globalAlpha = 1 - up; x.fillStyle = PINK;
        x.beginPath(); x.moveTo(px, py + s);
        x.bezierCurveTo(px - s * 1.7, py - s * 0.2, px - s * 0.7, py - s * 1.4, px, py - s * 0.45);
        x.bezierCurveTo(px + s * 0.7, py - s * 1.4, px + s * 1.7, py - s * 0.2, px, py + s);
        x.fill(); x.globalAlpha = 1;
      }
      break;
    case "morning": { // the sun comes up
      x.save(); x.translate(0, 30 - Math.min(1, since / 1.4) * 10);
      dot(0, 0, 9, GOLD);
      stroke(GOLD, 3, () => {
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4 + t;
          x.moveTo(Math.cos(a) * 13, Math.sin(a) * 13); x.lineTo(Math.cos(a) * 18, Math.sin(a) * 18);
        }
      });
      x.restore();
      closed(-15, -12, A); closed(15, -12, B); smile(-8, 9);
      break;
    }
    case "night": // eyes shut under the moon
      for (const [px, colour] of [[-15, A], [15, B]] as const) stroke(colour, 4.5, () => x.arc(px, 2, 8, Math.PI * 0.12, Math.PI * 0.88));
      smile(12, 8);
      x.fillStyle = GOLD; x.beginPath(); x.arc(0, -24, 12, 0.6, ROUND - 1); x.arc(7, -27, 10, ROUND - 1.5, 1, true); x.fill();
      [[-24, -18], [22, -22], [28, -4]].forEach(([px, py], i) => dot(px!, py!, 1.5 + Math.abs(Math.sin(t * 3 + i * 2)) * 1.5, WHITE));
      break;
    case "trouble": { // a plug that has come apart
      eyes(Math.sin(t * 14) * (t % 2 < 0.5 ? 2 : 0), -12, 7.5, 0.7);
      const gap = 5 + Math.abs(Math.sin(t * 2)) * 6;
      stroke(WHITE, 4, () => { x.moveTo(-32, 18); x.lineTo(-gap - 9, 18); x.moveTo(32, 18); x.lineTo(gap + 9, 18); });
      x.fillStyle = WHITE; x.fillRect(-gap - 11, 11, 11, 14); x.fillRect(gap, 11, 11, 14);
      stroke(GOLD, 2.5, () => { x.moveTo(-2, 6); x.lineTo(2, 11); x.moveTo(2, 27); x.lineTo(-2, 32); });
      break;
    }
    case "celebrate": { // confetti, then it settles on the tick
      if (since >= 3.5) { drawFace(x, "booked", t, since - 3.5); break; }
      const jump = Math.abs(Math.sin(t * 6));
      closed(-15, -8 - jump * 3, A); closed(15, -8 - jump * 3, B);
      x.fillStyle = LIGHT; x.beginPath(); x.ellipse(0, 5 - jump * 2, 15, 13, 0, 0, Math.PI); x.fill();
      const colours = [GOLD, PINK, "#4fd68a", LIGHT, B];
      for (let i = 0; i < 22; i++) {
        const fall = (t * 0.6 + i * 0.137) % 1;
        x.save(); x.translate(((i * 29) % 84) - 42 + Math.sin(fall * 9 + i) * 5, -48 + fall * 96); x.rotate(fall * 12 + i);
        x.fillStyle = colours[i % 5]!; x.fillRect(-2.5, -1.5, 5, 3);
        x.restore();
      }
      break;
    }
    case "waiting": break; // the ball's own picture
  }
}
