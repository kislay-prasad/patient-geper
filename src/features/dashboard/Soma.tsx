import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Icon } from "../../components/common/Icon";
import { ApiError } from "../../services/api-client";
import { soma } from "../../services/soma";
import { intentOf } from "../../utils/soma-intent";
import { SomaReports } from "./SomaReports";
import { SomaServices } from "./SomaServices";

const failure = (e: unknown) =>
  e instanceof ApiError && e.status === 429 ? "SOMA is answering another question. Please try again in a minute."
    : "SOMA could not answer just now. Please try again, or contact your hospital.";

type View = { show: "reports" | "tests" | "booking"; free: boolean; question: string; turn: number } | null;

/**
 * Reports, tests and appointments are real actions on the patient's records and hospital, and work by themselves. Other
 * questions go to the local model, only when it is there: no answer is ever imitated.
 */
export function Soma() {
  const [connected, setConnected] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState("");
  const [answer, setAnswer] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [view, setView] = useState<View>(null);
  const pending = useRef<AbortController | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const turn = useRef(0);

  useEffect(() => {
    const ac = new AbortController();
    soma.status(ac.signal).then((s) => setConnected(s.connected === true), () => { if (!ac.signal.aborted) setConnected(false); });
    return () => { ac.abort(); pending.current?.abort(); };
  }, []);
  useEffect(() => { if (open) box.current?.focus(); }, [open]);

  const reset = (text: string) => { pending.current?.abort(); setAsked(text); setAnswer(""); setWaiting(false); setView(null); };
  const show = (what: "reports" | "tests" | "booking", text = "", free = false) => setView({ show: what, free, question: text, turn: ++turn.current });
  const choose = (what: "reports" | "tests" | "booking", label: string) => { reset(label); show(what); };

  const send = (e: FormEvent) => {
    e.preventDefault();
    const text = question.trim();
    if (text.length < 2) return;
    reset(text); setQuestion("");
    const intent = intentOf(text);
    if (intent === "emergency") setAnswer("Please call your local emergency number now, or go to the nearest emergency department. You do not have to face this alone.");
    else if (intent === "meaning") { setAnswer("I cannot tell you what a result means. Please talk it through with your doctor or hospital. Your current reports are below."); show("reports"); }
    else if (intent === "reports") show("reports");
    else if (intent === "tests_offered") show("tests", text);
    else if (intent === "booking" || intent === "free_consultation") show("booking", text, intent === "free_consultation");
    else if (!connected) setAnswer("I cannot answer that just now. I can still show your reports, list tests and book an appointment.");
    else {
      const ac = new AbortController();
      pending.current = ac;
      setWaiting(true);
      soma.ask(text, ac.signal).then(
        (r) => { setAnswer(r.answer); setWaiting(false); },
        (err) => { if (!ac.signal.aborted) { setAnswer(failure(err)); setQuestion(text); setWaiting(false); } },
      );
    }
  };

  return (
    <section className="soma" aria-labelledby="soma-title">
      <div className="soma-head">
        {/* the supplied logo, used as it is: it has dark lettering, so it keeps its own light ground */}
        <h2 id="soma-title"><img className="soma-logo" src={`${import.meta.env.BASE_URL}brand/soma-by-geper.jpg`} width={551} height={180} alt="SOMA by GEPER" /></h2>
        <p>Your genetic assistant</p>
      </div>
      <p>
        I can get your reports, list tests and book an appointment{connected ? ", and answer questions about where your tests stand" : ""}. I cannot tell you what a result means.
        {connected ? " I am a trial version and can be wrong." : ""}
      </p>
      {!open ? (
        <button type="button" className="soma-button" onClick={() => setOpen(true)}>Start a conversation<Icon name="next" size={18} /></button>
      ) : (
        <>
          <div className="soma-chips" role="group" aria-label="Things SOMA can do">
            <button type="button" onClick={() => choose("reports", "Show my reports")}>My reports</button>
            <button type="button" onClick={() => choose("booking", "Book an appointment")}>Book appointment</button>
            <button type="button" onClick={() => choose("tests", "Which tests can I take?")}>Tests offered</button>
          </div>
          <form onSubmit={send}>
            <label htmlFor="soma-question">Your question</label>
            <textarea id="soma-question" ref={box} rows={2} maxLength={500} value={question} onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
            <button type="submit" className="soma-button" disabled={waiting || question.trim().length < 2}>Ask SOMA<Icon name="next" size={18} /></button>
          </form>
        </>
      )}
      <div aria-live="polite">
        {asked && <p className="soma-asked">You asked: {asked}</p>}
        {waiting && <p className="soma-answer">SOMA is thinking…</p>}
        {answer && <p className="soma-answer">{answer}</p>}
      </div>
      {view && (
        <div className="soma-panel" key={view.turn}>
          {view.show === "reports" ? <SomaReports />
            : <SomaServices show={view.show} question={view.question} free={view.free} onBook={(free) => show("booking", "", free)} />}
        </div>
      )}
      <p><Link to="/portal/support">Contact your hospital</Link></p>
    </section>
  );
}
