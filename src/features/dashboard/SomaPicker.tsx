import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { SomaBall } from "./SomaBall";

/** The three ways to talk to SOMA, rising out of its hologram. */
export function SomaPicker({ onChat, onVisual, onVoice, onClose, who }: { onChat: () => void; onVisual: () => void; onVoice: () => void; onClose: () => void; who?: string }) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => { first.current?.focus(); }, []);
  return createPortal(
    <>
      <div className="soma-holo-dim soma-pick-dim" aria-hidden="true" onClick={onClose} />
      <div className="soma-holo soma-pick" role="dialog" aria-modal="false" aria-label="Choose an assistant">
        <button type="button" ref={first} className="soma-pick-option" onClick={onChat}>Chatbot<small>Type your question</small></button>
        <button type="button" className="soma-pick-option" onClick={onVisual}>Help assistant (Visual)<small>{who ? `Talk face to face with ${who}` : "Talk face to face with Ved or Ira"}</small></button>
        <button type="button" className="soma-pick-option" onClick={onVoice}>Voice assistant<small>Just speak, hands free</small></button>
        <SomaBall />
      </div>
    </>,
    document.body,
  );
}
