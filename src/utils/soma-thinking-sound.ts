// "Breathing glow": a quiet hum that swells and fades while SOMA works out an answer, so it does not seem stuck. Made
// here as it plays; there is no sound file.
const EVERY = 1.5; // seconds between breaths
// pitch, loudness. The higher notes are there because small laptop speakers hardly play the low ones
const CHORD = [[262, 0.22], [264, 0.13], [392, 0.2], [524, 0.16], [784, 0.08]] as const;

let context: AudioContext | null = null;

/** Starts the sound, and returns the function that fades it out. */
export function thinkingSound(): () => void {
  if (!("AudioContext" in window)) return () => {};
  const audio = (context ??= new AudioContext());
  void audio.resume();
  const out = audio.createGain();
  out.connect(audio.destination);
  const breathe = () => {
    const now = audio.currentTime;
    for (const [pitch, loudness] of CHORD) {
      const note = audio.createOscillator();
      const swell = audio.createGain();
      note.frequency.value = pitch;
      swell.gain.setValueAtTime(0.0001, now);
      swell.gain.linearRampToValueAtTime(loudness, now + 0.3);
      swell.gain.exponentialRampToValueAtTime(0.0001, now + EVERY + 0.05);
      note.connect(swell);
      swell.connect(out);
      note.start(now);
      note.stop(now + EVERY + 0.1);
    }
  };
  breathe();
  const again = setInterval(breathe, EVERY * 1000);
  return () => {
    clearInterval(again);
    out.gain.setValueAtTime(1, audio.currentTime);
    out.gain.linearRampToValueAtTime(0, audio.currentTime + 0.2);
    setTimeout(() => out.disconnect(), 300);
  };
}
