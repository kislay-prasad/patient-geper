import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { madeAhead, voiceFor } from "../../services/soma-listen";
import { recordingOf, type Character } from "../../services/soma-voice";
import type { Face } from "../../utils/soma-face";
import { useDraggable } from "../../utils/drag";
import { SomaBall } from "./SomaBall";

const IDLE_MS = 30_000; // it leaves by itself when nobody has said anything for this long
const SLEEPY_MS = 8_000; // and looks sleepy for this long before it does

interface Props {
  character: Character;
  answer: { say: string; text: string; turn: number; read?: string[] };
  thinking: boolean;
  /** Reports or a form, when the patient asked to see them. */
  panel: ReactNode;
  showing: boolean;
  /** The page is darkened while the patient is talking with it, not once it has taken them somewhere. */
  dim: boolean;
  /** An appointment is half made, or SOMA has asked a question ("Shall I?"): they get longer to answer. */
  booking?: boolean;
  /** They have said something. Until then nothing moves but the opening animation and the logo itself. */
  engaged?: boolean;
  /** The patient is speaking right now. */
  userTalking?: boolean;
  /** The face that goes with what was just said. */
  mood?: Face;
  /** They spoke while it was still talking. */
  interrupted?: boolean;
  onSpeaking: (text: string, seconds: number) => void;
  onClose: () => void;
}

/** "Hey Soma": the two dots and their DNA, the logo's own animation inside a glass ball, in the bottom right corner. It answers out loud. */
export function SomaHologram({ character, answer, thinking, panel, showing, dim, booking, engaged, userTalking, mood = "waiting", interrupted, onSpeaking, onClose }: Props) {
  const [talking, setTalking] = useState(false);
  const [sleepy, setSleepy] = useState(false);
  // from the first word of an answer to its last, including the waits while the next sentence's voice is being made:
  // it must not doze off or leave in the middle of saying something
  const [voicing, setVoicing] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [intro, setIntro] = useState(true); // the gene's letters rain into place when it appears, then only the logo's own animation
  const hush = useRef<() => void>();
  // they spoke over it: it stops at once and listens
  useEffect(() => { if (userTalking) hush.current?.(); }, [userTalking]);
  const audio = useRef<AudioContext | null>(null);
  // written only when the voice does not say it, such as the details of a booking before the patient confirms them
  const unsaid = !answer.read && answer.text !== answer.say ? answer.text.slice(answer.say.length).trim() : "";

  useEffect(() => () => { void audio.current?.close(); audio.current = null; }, []);

  useEffect(() => {
    if (!answer.say) return;
    let gone = false;
    let playing: AudioBufferSourceNode | null = null;
    hush.current = () => { gone = true; playing?.stop(); setTalking(false); setVoicing(false); onSpeaking("", 0); };
    const sayAll = async () => {
      const all = [answer.say, ...(answer.read ?? [])];
      const voices = madeAhead(all, async (s) => (await recordingOf(character, s)) ?? (await voiceFor(s, character)), () => gone);
      for (const [n, sentence] of all.entries()) {
        const recording = await voices[n];
        if (gone || !recording || !("AudioContext" in window)) return;
        const context = (audio.current ??= new AudioContext());
        const sound = await context.decodeAudioData(Uint8Array.from(atob(recording.audio), (c) => c.charCodeAt(0)).buffer);
        await context.resume();
        if (gone) return;
        playing = context.createBufferSource();
        playing.buffer = sound;
        playing.connect(context.destination);
        playing.start();
        setTalking(true);
        onSpeaking(sentence, sound.duration);
        await new Promise((done) => setTimeout(done, sound.duration * 1000 + 120));
        if (!gone) setTalking(false);
      }
    };
    setVoicing(true);
    sayAll().catch(() => setTalking(false)).finally(() => { if (!gone) setVoicing(false); });
    return () => { gone = true; playing?.stop(); setTalking(false); setVoicing(false); onSpeaking("", 0); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answer.turn, character]);

  useEffect(() => {
    setSleepy(false);
    if (thinking || talking || voicing || showing || userTalking) return;
    // a list to read and choose from gets longer, and so does a booking they are in the middle of
    const stays = booking ? IDLE_MS * 4 : unsaid ? IDLE_MS * 3 : IDLE_MS;
    const doze = setTimeout(() => setSleepy(true), stays - SLEEPY_MS);
    const leave = setTimeout(onClose, stays);
    return () => { clearTimeout(doze); clearTimeout(leave); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thinking, talking, voicing, showing, userTalking, booking, answer.turn]);

  // the ball can be picked up and put anywhere
  useDraggable(box, (t) => !!t.closest(".soma-holo-ball"));
  const state = thinking ? "thinking" : talking ? "talking" : "listening";
  // a serious face is never replaced. While it is talking, a sound is likely its own voice, not theirs
  const face: Face = mood === "calm" ? "calm" : interrupted ? "interrupt" : userTalking && !talking ? "listening" : thinking ? "thinking" : sleepy && engaged ? "sleepy" : engaged ? mood : "waiting";
  return createPortal(
    <>
    <div className={dim ? "soma-holo-dim" : "soma-holo-dim off"} aria-hidden="true" />
    <div ref={box} className={`soma-holo ${state}`} role="dialog" aria-modal="false" aria-label="SOMA">
      {showing && <div className="soma soma-holo-panel">{panel}</div>}
      {unsaid && !thinking && <p className="soma-holo-words">{unsaid}</p>}
      {/* for screen readers: what is being said */}
      <p className="sr-only" role="status">{thinking ? "SOMA is thinking" : answer.say}</p>
      <SomaBall face={face} intro={intro} onIntroDone={() => setIntro(false)} />
    </div>
    </>,
    document.body,
  );
}
