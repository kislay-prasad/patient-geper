import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { speech } from "../../services/soma-listen";
import type { Lang } from "../../utils/soma-words";
import { isEcho, isNoise, Segmenter } from "../../utils/vad";
import { encodeWav } from "../../utils/wav";

const RATE = 16000;
const FRAME = 1024; // 64 ms
const BEFORE = 6; // frames kept from just before the voice was noticed, so the first word is not cut

export interface Saying { text: string; until: number }

/** The same sound at fewer samples a second, by averaging. */
function slower(sound: Float32Array, from: number, to: number): Float32Array {
  if (from <= to) return sound;
  const step = from / to;
  return Float32Array.from({ length: Math.floor(sound.length / step) }, (_, n) => {
    const part = sound.subarray(Math.floor(n * step), Math.floor((n + 1) * step));
    return part.reduce((sum, v) => sum + v, 0) / part.length;
  });
}

/**
 * The virtual assistant's ears. Asks for the microphone as soon as it appears, then listens by itself: when the patient
 * stops talking, what they said is handed on as text. `unavailable` is called if that cannot work, so typing is offered.
 */
export function SomaListen({ onText, language, saying, unavailable, onBusy, onTalking }: { onText: (text: string) => void; language: () => Lang | "wake"; saying: MutableRefObject<Saying>; unavailable: () => void; onBusy?: (busy: boolean) => void; onTalking?: (talking: boolean) => void }) {
  const [state, setState] = useState("Please allow the microphone so we can talk.");
  const latest = useRef({ onText, language, unavailable, onBusy, onTalking });
  latest.current = { onText, language, unavailable, onBusy, onTalking };

  useEffect(() => {
    let gone = false;
    let stream: MediaStream | null = null;
    let context: AudioContext | null = null;
    let newest = 0;
    let rate = RATE; // what the microphone's sound arrives at
    // a browser may hold the sound back until the page has been clicked, which after a reload it has not been yet
    const resume = () => void context?.resume();
    document.addEventListener("pointerdown", resume);
    document.addEventListener("keydown", resume);
    const stop = () => {
      document.removeEventListener("pointerdown", resume);
      document.removeEventListener("keydown", resume);
      stream?.getTracks().forEach((t) => t.stop()); void context?.close(); stream = null; context = null;
    };
    const giveUp = (why: string) => { if (!gone) { setState(why); latest.current.unavailable(); } };

    const nowSaying = () => (saying.current.until > performance.now() ? saying.current.text : "");

    /** `began`: what SOMA was saying when this sound started. By the time it ends, SOMA may have finished. */
    const heard = async (frames: Float32Array[], began: string) => {
      const joined = new Float32Array(frames.reduce((n, f) => n + f.length, 0));
      frames.reduce((at, f) => { joined.set(f, at); return at + f.length; }, 0);
      const all = slower(joined, rate, RATE);
      const mine = ++newest;
      const during = began || nowSaying();
      setState("One moment…");
      latest.current.onBusy?.(true);
      try {
        const text = (await speech.toText(encodeWav(all, RATE), latest.current.language())).text.trim();
        if (gone || mine !== newest) return; // a newer question replaces this one
        setState("Listening… just speak.");
        latest.current.onBusy?.(false);
        // one character can be a whole answer: "2"
        if (!isNoise(text) && !(during && isEcho(text, during))) latest.current.onText(text.slice(0, 500));
      } catch {
        if (!gone && mine === newest) { setState("I could not hear that. Please say it again."); latest.current.onBusy?.(false); }
      }
    };

    const begin = async () => {
      if (!navigator.mediaDevices || !("AudioContext" in window)) return giveUp("This browser cannot use the microphone. Please type.");
      const status = await speech.status().catch(() => null);
      if (gone) return;
      if (!status?.listening) return giveUp("Listening is not available here. Please type your question.");
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      } catch {
        return giveUp("The microphone is not allowed. Allow it in your browser, or type your question.");
      }
      if (gone) return stop();
      // some browsers (Firefox and those built on it) cannot take the microphone at 16 kHz: use their own rate there
      let source: MediaStreamAudioSourceNode;
      context = new AudioContext({ sampleRate: RATE });
      try {
        source = context.createMediaStreamSource(stream);
      } catch {
        void context.close();
        context = new AudioContext();
        source = context.createMediaStreamSource(stream);
      }
      resume(); // not waited for: it would never finish while the browser is holding the sound back
      rate = context.sampleRate || RATE;
      const size = rate > RATE ? FRAME * 4 : FRAME;
      const segmenter = new Segmenter();
      let frames: Float32Array[] = [];
      let talking = false;
      let began = "";
      const tap = context.createScriptProcessor(size, 1, 1);
      tap.onaudioprocess = (e) => {
        const frame = new Float32Array(e.inputBuffer.getChannelData(0));
        const level = Math.sqrt(frame.reduce((sum, v) => sum + v * v, 0) / frame.length);
        frames.push(frame);
        const event = segmenter.push(level, (size / rate) * 1000, saying.current.until > performance.now());
        if (event === "start") { talking = true; began = nowSaying(); latest.current.onTalking?.(true); setState("I'm listening…"); }
        else if (event === "end") { talking = false; latest.current.onTalking?.(false); void heard(frames, began); frames = []; }
        else if (event === "discard") { talking = false; latest.current.onTalking?.(false); frames = []; setState("Listening… just speak."); }
        if (!talking && frames.length > BEFORE) frames = frames.slice(-BEFORE);
      };
      source.connect(tap);
      tap.connect(context.destination); // it writes nothing out; without this the browser does not run it
      setState("Listening… just speak.");
    };

    void begin().catch(() => giveUp("I could not start the microphone. Please type your question."));
    return () => { gone = true; stop(); };
  }, [saying]);

  return <p className="soma-listening" role="status">{state}</p>;
}
