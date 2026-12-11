import { describe, expect, it } from "vitest";
import { drawFace, faceFor, motionOf, type Face } from "../../src/utils/soma-face";
import { saysGoodbye } from "../../src/utils/soma-goodbye";
import type { LineKey } from "../../src/utils/soma-words";

describe("the face that goes with what SOMA says", () => {
  it.each<[LineKey, string]>([
    ["report", "report"], ["goingTo", "navigate"], ["askDate", "booking"], ["booked", "celebrate"], ["askDoctor", "doctor"], ["askTime", "clock"], ["askPhone", "phone"],
    ["thanks", "thanks"], ["speakHindi", "language"], ["checkFailed", "trouble"], ["tests", "tests"],
    ["bye", "goodbye"], ["cancelled", "stop"], ["sorry", "sorry"], ["other", "confused"], ["awake", "happy"],
  ])("%s", (key, face) => { expect(faceFor(key)).toBe(face); });

  it.each<LineKey>(["emergency", "advice"])("is calm and still for %s", (key) => {
    expect(faceFor(key)).toBe("calm");
    expect(motionOf("calm", 5, 1)).toEqual({ y: 0, tilt: 0, size: 1, wobble: 0 });
  });
});

describe("good night", () => {
  it.each(["Good night.", "okay good night Soma", "शुभ रात्रि"])("is a goodbye: %s", (said) => { expect(saysGoodbye(said)).toBe(true); });
  it.each(["I did not have a good night", "can I come at night"])("is not: %s", (said) => { expect(saysGoodbye(said)).toBe(false); });
});

describe("every face", () => {
  const faces: Face[] = ["waiting", "listening", "thinking", "report", "navigate", "booking", "booked", "tests", "goodbye", "interrupt", "click", "happy", "stop", "sorry", "confused", "sleepy", "calm", "phone", "clock", "doctor", "download", "language", "thanks", "morning", "night", "trouble", "celebrate"];
  // a canvas that accepts any call: what is checked is that no face throws, at any moment of its movement
  const canvas = new Proxy({}, { get: (_, name) => (name === "then" ? undefined : () => {}), set: () => true }) as unknown as CanvasRenderingContext2D;

  it.each(faces)("%s draws", (face) => {
    for (const t of [0, 0.2, 0.5, 1, 1.5, 2.3, 4]) for (const clicks of [0, 1, 2]) {
      expect(() => drawFace(canvas, face, t, t, clicks)).not.toThrow();
      expect(Object.values(motionOf(face, t, t)).every(Number.isFinite)).toBe(true);
    }
  });
});
