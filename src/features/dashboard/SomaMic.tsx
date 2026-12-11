import { useEffect, useRef, useState } from "react";
import { speech } from "../../services/soma-listen";
import type { Lang } from "../../utils/soma-words";
import { isNoise } from "../../utils/vad";
import { toWav } from "../../utils/wav";

const LONGEST_MS = 12_000; // keeps the upload under the proxy's 1 MB limit

/** Press to speak, press again to stop. What was said is handed on as text. */
export function SomaMic({ onText, language }: { onText: (text: string) => void; language: () => Lang }) {
  const [offered, setOffered] = useState(false);
  const [state, setState] = useState<"idle" | "recording" | "reading">("idle");
  const [problem, setProblem] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const latest = useRef(onText);
  latest.current = onText;
  const gone = useRef(false);

  useEffect(() => {
    gone.current = false;
    if (navigator.mediaDevices && "MediaRecorder" in window) {
      speech.status().then((s) => { if (!gone.current) setOffered(s.listening === true); }).catch(() => {});
    }
    return () => {
      gone.current = true;
      if (recorder.current?.state === "recording") recorder.current.stop(); // lets go of the microphone
    };
  }, []);

  const start = async () => {
    setProblem("");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setProblem("I could not use your microphone. Please type your question.");
      return;
    }
    const parts: Blob[] = [];
    const made = new MediaRecorder(stream);
    const limit = window.setTimeout(() => { if (made.state === "recording") made.stop(); }, LONGEST_MS);
    made.ondataavailable = (e) => parts.push(e.data);
    made.onstop = async () => {
      window.clearTimeout(limit);
      stream.getTracks().forEach((t) => t.stop());
      if (gone.current) return;
      setState("reading");
      try {
        const { text } = await speech.toText(await toWav(new Blob(parts)), language());
        if (gone.current) return;
        if (isNoise(text)) setProblem("I did not catch that. Please try again.");
        else latest.current(text.trim().slice(0, 500));
      } catch {
        if (!gone.current) setProblem("I could not hear that just now. Please type your question.");
      }
      if (!gone.current) setState("idle");
    };
    made.start();
    recorder.current = made;
    setState("recording");
  };

  if (!offered) return null;
  return (
    <>
      <button type="button" className="soma-button" aria-pressed={state === "recording"} disabled={state === "reading"}
        onClick={() => (state === "recording" ? recorder.current?.stop() : start())}>
        {state === "recording" ? "Stop and send" : state === "reading" ? "Listening…" : "Speak"}
      </button>
      {problem && <p className="soma-note" role="alert">{problem}</p>}
    </>
  );
}
