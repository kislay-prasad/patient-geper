import { useEffect, useRef, useState } from "react";
import { madeAhead, voiceFor } from "../../services/soma-listen";
import { recordingOf, type Character } from "../../services/soma-voice";
import type { Avatar } from "./soma-avatar";

interface Props {
  character: Character;
  sentence: string;
  /** Sentences to go on to after it, such as the patient's summary. */
  read?: string[];
  turn: number;
  /** An answer is being worked out: the face looks up and moves, so it does not seem stuck. */
  thinking?: boolean;
  /** The patient is speaking: it stops talking and listens. */
  hush?: boolean;
  onSpeaking: (text: string, seconds: number) => void;
}

/** Ved or Ira saying the current answer. If the face cannot load, the written answers still work. */
export function SomaFace({ character, sentence, read, turn, thinking, hush, onSpeaking }: Props) {
  const stopTalking = useRef<() => void>();
  useEffect(() => { if (hush) stopTalking.current?.(); }, [hush]);
  const node = useRef<HTMLDivElement>(null);
  const [avatar, setAvatar] = useState<Avatar | null>(null);
  const [shown, setShown] = useState<Character | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let made: Avatar | null = null;
    let gone = false;
    // no 3D graphics, no face (also the case in unit tests)
    if (!("WebGL2RenderingContext" in window)) { setFailed(true); return; }
    import("./soma-avatar").then(({ createAvatar }) => {
      if (gone || !node.current) return;
      made = createAvatar(node.current);
      setAvatar(made);
    }).catch(() => { if (!gone) setFailed(true); });
    return () => { gone = true; made?.close(); };
  }, []);

  useEffect(() => {
    if (!avatar) return;
    let gone = false;
    setShown(null);
    avatar.show(character).then(() => { if (!gone) setShown(character); }).catch(() => { if (!gone) setFailed(true); });
    return () => { gone = true; };
  }, [avatar, character]);

  useEffect(() => {
    if (!avatar || shown !== character) return;
    avatar.quiet();
    onSpeaking("", 0);
    if (!sentence) return;
    let gone = false;
    stopTalking.current = () => { gone = true; avatar.quiet(); onSpeaking("", 0); };
    // a recorded sentence if there is one; otherwise it is made now
    const voiceOf = async (text: string) => (await recordingOf(character, text)) ?? (read ? voiceFor(text, character) : null);
    const sayAll = async () => {
      const all = [sentence, ...(read ?? [])];
      const voices = madeAhead(all, voiceOf, () => gone);
      for (let n = 0; n < all.length && !gone; n++) {
        const recording = await voices[n];
        if (!recording || gone) continue;
        const seconds = await avatar.say(recording);
        onSpeaking(all[n]!, seconds);
        if (n + 1 < all.length) await new Promise((done) => setTimeout(done, seconds * 1000 + 120));
      }
    };
    sayAll().catch(() => {}); // the words are on the screen either way
    return () => { gone = true; };
  }, [avatar, shown, character, sentence, turn]);

  useEffect(() => {
    if (!avatar || shown !== character || !thinking) return;
    avatar.quiet();
    return avatar.think();
  }, [avatar, shown, character, thinking]);

  if (failed) return null;
  return (
    <>
      <div className="soma-face" ref={node} role="img" aria-label={character === "ira" ? "Ira, an animated assistant" : "Ved, an animated assistant"} />
      {shown !== character && <p className="soma-loading">Loading…</p>}
    </>
  );
}
