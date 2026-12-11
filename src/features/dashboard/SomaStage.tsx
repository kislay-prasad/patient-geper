import { useCallback, useEffect, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Character } from "../../services/soma-voice";
import type { Lang } from "../../utils/soma-words";
import { SomaFace } from "./SomaFace";
import { useDraggable } from "../../utils/drag";
import { SomaAurora } from "./SomaAurora";
import { SomaChoose } from "./SomaChoose";
import { SomaIntro } from "./SomaIntro";
import { SomaListen, type Saying } from "./SomaListen";

interface Props {
  character: Character | null;
  answer: { say: string; text: string; turn: number; read?: string[] };
  asked: string;
  panel: ReactNode;
  typing: ReactNode;
  onChoose: (who: Character) => void;
  onHeard: (text: string) => void;
  language: () => Lang | "wake";
  /** What SOMA is saying now, so the microphone does not take it for the patient. */
  saying: MutableRefObject<Saying>;
  /** An answer is being worked out. */
  thinking: boolean;
  onClose: () => void;
  /** In a corner of the screen, with the page usable behind it. */
  small: boolean;
  onSmall: (small: boolean) => void;
}

/** The virtual assistant: choose Ved or Ira, then simply talk. It fills the screen, or waits in a corner. */
export function SomaStage({ character, answer, asked, panel, typing, onChoose, onHeard, language, saying, thinking, onClose, small, onSmall }: Props) {
  const close = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  // in the corner it can be picked up by its top bar and put anywhere
  useDraggable(box, (t) => !!t.closest(".soma-small .soma-stage-bar") && !t.closest("button"));
  const [intro, setIntro] = useState(true);
  const [typed, setTyped] = useState(false); // only when listening cannot work
  const [talking, setTalking] = useState(false); // the patient is speaking
  const speaking = useCallback((text: string, seconds: number) => { saying.current = { text, until: performance.now() + seconds * 1000 + 600 }; }, [saying]);

  useEffect(() => {
    if (small) return; // the page behind is in use: it keeps the focus, the scrolling and the Escape key
    close.current?.focus();
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", escape);
    document.body.classList.add("soma-open");
    return () => { document.removeEventListener("keydown", escape); document.body.classList.remove("soma-open"); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [small]);

  return createPortal(
    <div ref={box} className={small ? "soma soma-stage soma-small" : "soma soma-stage"} role="dialog" aria-modal={!small} aria-label="Help assistant (Visual)">
      <SomaAurora />
      <div className="soma-stage-bar">
        <strong>{small ? "SOMA" : "SOMA help assistant (Visual)"}</strong>
        {character && (
          <button type="button" className="soma-glass shrink" aria-label={small ? "Maximize" : "Minimize"} data-tip={small ? "Maximize" : "Minimize"} onClick={() => onSmall(!small)}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {small ? <path d="M9 5H5v4M15 5h4v4M9 19H5v-4M15 19h4v-4" /> : <path d="M5 9h4V5M19 9h-4V5M5 15h4v4M19 15h-4v4" />}
            </svg>
          </button>
        )}
        <button type="button" ref={close} className="soma-glass close" aria-label="Close" data-tip="Close" onClick={onClose}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      {!character ? (
        <div className="soma-choose" role="group" aria-label="Choose your assistant">
          {/* the gene's letters rain into place and settle into the logo as soon as it opens */}
          <div className="soma-stage-intro" aria-hidden="true">
            <img src={`${import.meta.env.BASE_URL}brand/soma-hologram.svg`} alt="" />
            {intro && <SomaIntro onDone={() => setIntro(false)} />}
          </div>
          <p>Who would you like to talk to?</p>
          <SomaChoose onChoose={onChoose} />
        </div>
      ) : (
        <div className="soma-talk">
          <div>
            <SomaFace character={character} sentence={answer.say} read={answer.read} turn={answer.turn} thinking={thinking} hush={talking} onSpeaking={speaking} />
            <p className="soma-note">AI assistant, not a doctor.</p>
          </div>
          <div>
            <SomaListen onText={onHeard} language={language} saying={saying} unavailable={() => setTyped(true)} onTalking={setTalking} />
            <div aria-live="polite">
              {asked && <p className="soma-asked">You asked: {asked}</p>}
              {thinking
                ? <p className="soma-thinking"><img src={`${import.meta.env.BASE_URL}brand/soma-mark-thinking.svg`} width={56} height={56} alt="" />Thinking…</p>
                : answer.text && <p className="soma-answer">{answer.text}</p>}
            </div>
            {panel}
            {typed && typing}
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
