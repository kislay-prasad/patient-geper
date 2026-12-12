import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Icon } from "../../components/common/Icon";
import { ApiError } from "../../services/api-client";
import { booking } from "../../services/booking";
import { prepareVoice, speech } from "../../services/soma-listen";
import { reports as reportsApi } from "../../services/reports";
import { getTests } from "../../services/tests";
import type { Character } from "../../services/soma-voice";
import { answersBooking, continueBooking, startBooking, summary, wantsAnyDoctor, type Clinic, type Draft, type Turn } from "../../utils/soma-booking";
import type { ReportSummary, Test } from "../../types/api";
import { askWhich, choiceLabel, namesReport, pickReport, releasedOn, type ReportChoice } from "../../utils/soma-pick-report";
import { isStanding, newestFirst, reportStatus, sortTests, testName, testStatus } from "../../utils/model";
import { formatDate, shortRef } from "../../utils/format";
import { comfortLine, isUnwell, unwellLine, betterLine, COMFORT_TURNS, feelsBetter, helpNumbers, stillTalking, humanHelp, isDistressed, keepGoingLine, selfHarmLine, startLine, talksOfSelfHarm } from "../../utils/soma-comfort";
import { isScolding, intentOf, languageOf, namedDoctor, type Intent, languageAsked } from "../../utils/soma-intent";
import { pageAsked } from "../../utils/soma-pages";
import { asksAboutThisScreen, asksTestCount, asksToExplain, countOfTests, isAboutSomethingElse, isQuestion, needsWarning, pageText } from "../../utils/soma-explain";
import { parseDate, parseTime, yesOrNo, parseChoice } from "../../utils/soma-parse";
import { whichTest } from "../../utils/soma-which-test";
import { aboutTrouble, progressAnswer, saysSomethingWentWrong, troubleAnswer } from "../../utils/soma-why";
import { asksForSomeoneElses, contactAnswer, contactAsked, hasWanted, loadContact, type Contact, type Wanted } from "../../utils/soma-contact";
import { SomaContact } from "./SomaContact";
import { patient as patientApi } from "../../services/patient";
import { afterWake } from "../../utils/soma-wake";
import { slotText } from "../../utils/booking-text";
import { thinkingSound } from "../../utils/soma-thinking-sound";
import { saysGoodbye } from "../../utils/soma-goodbye";
import { switchTo } from "../../utils/soma-switch";
import { lookAsked } from "../../utils/soma-theme";
import { appointmentAnswer, asksMyAppointment, rememberBooked, upcoming } from "../../utils/appointments";
import { asksToReadOut } from "../../utils/soma-read";
import { savedAppointments, setTheme, useTheme, chooseHeyVoice, hasPickedVoice, useHasPickedVoice, heyVoice, microphoneBlocked, savePhone, forgetPhone, savedPhone, setHeySoma, useHeySoma, useHeyVoice, useMicrophoneBlocked } from "../../utils/soma-settings";
import { inPassages, toRead, toShort } from "../../utils/soma-summary";
import { ASKS_SKILLS, explain, greeting, line, shortIntro, skills, type Lang, type LineKey } from "../../utils/soma-words";
import { useSession } from "../authentication/session";
import { SomaHologram } from "./SomaHologram";
import { SomaListen, type Saying } from "./SomaListen";
import { SomaMic } from "./SomaMic";
import { SomaReports } from "./SomaReports";
import { SomaServices } from "./SomaServices";
import { SomaPicker } from "./SomaPicker";
import { faceFor, type Face } from "../../utils/soma-face";
import { SomaStage } from "./SomaStage";
import { SomaSummary } from "./SomaSummary";
import { loadHospital } from "./useHospital";

type View = { show: "reports" | "tests" | "booking"; question: string; turn: number; orderId?: string } | { show: "summary"; summary: ReportSummary; name: string; turn: number } | { show: "pick"; choices: ReportChoice[]; turn: number } | { show: "contact"; contact: Contact; wanted: Wanted; turn: number } | null;
const NAMES = { ved: "Ved", ira: "Ira" } as const;
const SUGGESTIONS = ["What does my report say?", "Show my reports", "Book an appointment", "Which tests can I take?"];
const MARK = `${import.meta.env.BASE_URL}brand/soma-mark.svg`;
// what the model may decide a question means. Not "yes": only the patient's own clear words confirm anything.
// small talk after SOMA asks how the patient is
const HOW_ARE_YOU = /\bhow (are|r) (you|u)\b|कैसे हो|कैसी हो|कैसे हैं/i;
const FEELING = /^\W*((i'?m|i am)\W+)?((doing|feeling)\W+)?((very|really|so|pretty)\W+)?(?<mood>good|fine|great|well|not bad|all good|not good|not well|bad|sick|unwell|worried|ठीक हूँ|अच्छा हूँ|अच्छी हूँ)(\W+(thanks|thank you|and you|how are you))?\W*$/i;
const WANTS_FILE = /download|\bpdf\b|डाउनलोड/i;
const mentionsReport = (text: string) => /report|result|summary|download|\bpdf\b|र[िीे]पो(र्)?ट|रिज़ल्ट|रिजल्ट|नतीज|डाउनलोड/i.test(text);
const GUESSABLE: Intent[] = ["emergency", "menu", "advice", "meaning", "tests_offered", "booking", "reports", "greeting", "thanks"];

/**
 * A search bar at the top of every page. What is typed there is answered in writing, in a sheet that drops down under it; or
 * the patient chooses the virtual assistant (Ved or Ira, with a face and voice). Both do the same things, by conversation,
 * in English or Hindi: reports and appointments are real actions on the patient's records and
 * hospital, and a patient's result is only ever the patient report a clinician approved. A local model writes one kind of
 * answer: explaining a test or a word from what is on the page, always ending with a warning that it may be wrong. Buttons and forms appear only when the patient asks for the menu.
 */
export function Soma() {
  const { patient } = useSession();
  // hologram: woken by "Hey Soma"
  const [mode, setMode] = useState<"chat" | "assistant" | "hologram" | null>(null);
  const [character, setCharacter] = useState<Character | null>(null);
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState("");
  // say: the sentence that is spoken. text: what is written, which may add names, dates and codes.
  // read: what the assistant goes on to read aloud after the sentence
  const [answer, setAnswer] = useState<{ say: string; text: string; turn: number; read?: string[] }>({ say: "", text: "", turn: 0 });
  const [view, setView] = useState<View>(null);
  const [menu, setMenu] = useState(false);
  const [thinking, setThinking] = useState(false); // an answer is being worked out
  const [suggesting, setSuggesting] = useState(false); // the list under the empty bar
  const [picking, setPicking] = useState(false); // the three assistants, shown by the button beside the bar
  const [log, setLog] = useState<Array<{ turn: number; asked: string; text: string }>>([]); // the chat so far, above the latest
  const chatEnd = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLInputElement>(null);
  const orb = useRef<HTMLButtonElement>(null);
  const chatInput = useRef<HTMLInputElement>(null);
  // the chat opens ready to type in; not on a touch screen, where that would raise the keyboard over the answer
  useEffect(() => {
    if (mode === "chat" && !window.matchMedia?.("(pointer: coarse)").matches) chatInput.current?.focus();
  }, [mode]);
  // "Hey Soma": switched on from the bar's list, off in Settings, and remembered; it listens only while the portal is open
  const wakeOn = useHeySoma();
  const blocked = useMicrophoneBlocked();
  const wake = wakeOn && !blocked;
  const quietRoom = useRef<Saying>({ text: "", until: 0 });
  const hologramVoice = useHeyVoice(); // chosen in Settings
  const [dim, setDim] = useState(true); // the page behind the hologram
  const [hearing, setHearing] = useState(false); // the patient has stopped talking and the words are being made out
  const [userTalking, setUserTalking] = useState(false); // the patient is speaking right now
  const [mood, setMood] = useState<Face>("waiting"); // the face the ball pulls for what was just said
  const [interrupted, setInterrupted] = useState(false); // they spoke while SOMA was still talking
  useEffect(() => {
    if (mood === "waiting" || mood === "calm") return; // a serious face stays until the next answer
    const back = setTimeout(() => setMood("waiting"), 8000);
    return () => clearTimeout(back);
  }, [mood, answer.turn]);
  useEffect(() => {
    if (!interrupted) return;
    const over = setTimeout(() => setInterrupted(false), 1200);
    return () => clearTimeout(over);
  }, [interrupted]);
  const saving = useRef(false); // an appointment is being sent: nothing else is taken until it is known to be booked or not
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [small, setSmall] = useState(false); // the virtual assistant tucked into a corner, so the page can be used
  const turn = useRef(0);
  const lang = useRef<Lang>("en");
  const chosen = useRef<Lang | null>(null); // the language they asked for: it stays, whatever is heard after
  const draft = useRef<Draft | null>(null);
  const clinic = useRef<Clinic | null>(null);
  const newest = useRef(0); // an answer that arrives after a newer question is dropped
  // what SOMA has just asked: to go through a report's summary, to give all the details after the short one, or to book
  // a report is always named before its summary is read, and with several the patient first picks one
  const offered = useRef<{ choice: ReportChoice } | { details: ReportSummary; choice: ReportChoice } | { pick: ReportChoice[] } | { booking: true } | null>(null);
  // what SOMA remembers while the page is open, even after closing the assistant
  const memory = useRef<{ phone?: string; booked?: string }>({});

  // on a new page the written answer is put away, and the virtual assistant moves to the corner
  useEffect(() => { setDim(false); setSuggesting(false); setPicking(false); setSmall(true); setMode((now) => (now === "assistant" || now === "hologram" ? now : null)); }, [pathname]);
  // while it works out a spoken answer, a quiet sound shows it has not got stuck
  useEffect(() => {
    const stillTalking = !thinking && quietRoom.current.until > performance.now();
    if (!(thinking || hearing) || stillTalking || (mode !== "hologram" && mode !== "assistant")) return;
    quietRoom.current = { text: "", until: Infinity }; // so the microphone does not take it for the patient
    const stop = thinkingSound();
    return () => { quietRoom.current = { text: "", until: 0 }; stop(); };
  }, [thinking, hearing, mode]);
  // the chat stays scrolled to the newest message
  useEffect(() => { const box = chatEnd.current; if (box) box.scrollTop = box.scrollHeight; }, [answer.turn, thinking, view, mode]);
  const inCorner = mode === "assistant" && small;
  const fullScreen = mode === "assistant" && !small;

  // "/" goes to the bar from anywhere; Escape puts away the answer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typingElsewhere = e.target instanceof HTMLElement && e.target.closest("input, textarea, select");
      if (e.key === "/" && !typingElsewhere && !fullScreen) { e.preventDefault(); bar.current?.focus(); }
      if (e.key === "Escape" && mode !== "assistant") {
        if (mode === "chat" || picking) orb.current?.focus(); // back to where they opened it from, not the top of the page
        setMode(null); setSuggesting(false); setPicking(false);
      }
      // the corner assistant stays: Escape there only closes the bar's list
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mode, fullScreen, picking]);

  // whose voice is answering, if any. A ref, so that it is already right in the same moment "Hey Soma" wakes it
  const voice = useRef<Character | null>(null);
  voice.current = mode === "assistant" ? character : mode === "hologram" ? hologramVoice : null;
  const female = () => voice.current === "ira";
  const say = (sentence: string, detail?: string, read?: string[]) => {
    setThinking(false);
    setMood("waiting");
    setAnswer({ say: sentence, text: detail ? `${sentence}\n${detail}` : sentence, turn: ++turn.current, read });
  };
  /** For a sentence that has no recording: "Thinking…" stays until its voice is ready, so both start together. */
  const sayWithVoice = async (mine: number, sentence: string, detail: string, read: string[]) => {
    if (voice.current) await prepareVoice(sentence, voice.current);
    if (mine === newest.current) { say(sentence, detail, read); setMood("tests"); } // looking something up for them
  };
  const tell = (key: LineKey, detail?: string) => { say(line(key, lang.current, female()), detail); setMood(faceFor(key)); };
  const show = (what: "reports" | "tests" | "booking", text = "", orderId?: string) => setView({ show: what, question: text, turn: ++turn.current, orderId });
  const clear = () => { setView(null); setMenu(false); setThinking(false); };
  /**
   * "Comfort": the patient is frightened or in despair, so for a while SOMA only keeps them company (see soma-comfort.ts).
   * It ends when they say they are better, ask for something to be done, or after a while, when it suggests a person.
   */
  const comfort = useRef<{ turn: number; history: Array<{ who: "patient" | "soma"; text: string }>; atRisk: boolean; risk: number } | null>(null);
  const forget = () => { comfort.current = null; draft.current = null; offered.current = null; newest.current++; lang.current = chosen.current ?? "en"; setAsked(""); clear(); };

  const theme = useTheme();
  const picked = useHasPickedVoice();
  const chosenName = picked ? NAMES[heyVoice()] : undefined; // once they have chosen, only that one is mentioned
  const openAssistant = () => {
    forget(); setSuggesting(false); setSmall(false); setMode("assistant"); setCharacter(null); say("");
    // chosen once, it is kept: they are only asked again if they ask to be (in Settings)
    if (hasPickedVoice()) meet(heyVoice());
  };
  /** Says what SOMA can do, after `opening` if there is one. */
  const introduce = (opening: string | null, isFemale: boolean) => {
    const [first, ...rest] = [...(opening ? [opening] : []), ...skills(lang.current, isFemale)];
    say(first!, rest.join("\n"), rest);
  };
  const meet = (who: Character) => { forget(); setCharacter(who); chooseHeyVoice(who); say(shortIntro(NAMES[who], lang.current)); };
  const close = () => { setLog([]); forget(); setHearing(false); setUserTalking(false); setMode(null); setCharacter(null); say(""); };

  /** The patient's hospital, ready for booking, or null if it cannot be booked here. */
  const findClinic = async (): Promise<Clinic | null> => {
    const found = await loadHospital(new AbortController().signal);
    const { listingId, schedule } = found;
    if (!listingId || !schedule?.bookable) return null;
    return {
      listingId, doctors: schedule.doctors, firstDate: schedule.first_date, lastDate: schedule.last_date, free: schedule.free_consultation,
      patientName: patient?.name ?? "", hospitalPhone: found.phone ?? null,
      match: (date, time, doctor) => booking.match(listingId, date, time, doctor),
      book: async (request) => {
        saving.current = true;
        try { const made = await booking.book(request); rememberBooked(patient?.patient_id, made); return made; } finally { saving.current = false; }
      },
    };
  };

  const book = async (text: string, free: boolean, mine: number) => {
    setThinking(true);
    let next: Turn;
    try {
      if (!draft.current) clinic.current = await findClinic();
      if (!clinic.current) { if (mine === newest.current) tell("noBooking"); return; }
      next = draft.current
        ? await continueBooking(draft.current, text, clinic.current, lang.current)
        : await startBooking(text, free, clinic.current, lang.current, memory.current.phone ?? (patient ? savedPhone(patient.patient_id) : undefined));
    } catch {
      // what they have told it so far is kept, so they only say the last thing again
      if (mine === newest.current) tell("checkFailed", stillBooking());
      return;
    }
    const used = draft.current?.phone;
    if (mine !== newest.current) {
      // they closed it while the appointment was being sent. It was still made, so it is remembered
      if (next.say === "booked") { memory.current.booked = next.detail; if (used && patient) savePhone(patient.patient_id, used); }
      return;
    }
    draft.current = next.draft;
    if (next.draft?.phone) memory.current.phone = next.draft.phone;
    if (next.say === "changePhone") memory.current.phone = undefined; // not offered again once they want another
    if (next.say === "tooManyBookings") { memory.current.phone = undefined; forgetPhone(); } // that number is full
    if (next.say === "booked" && used && patient) savePhone(patient.patient_id, used);
    if (next.say === "booked") memory.current.booked = next.detail;
    tell(next.say, next.detail);
  };

  /** Under the answer to a side question: the booking is still waiting, and this is what it was asking. */
  const stillBooking = () => {
    const step = draft.current?.step;
    if (!step) return undefined;
    const asking = ({ doctor: "stillDoctor", date: "askDate", time: "askTime", phone: "askPhone", confirm: "confirm" } as const)[step];
    const old = draft.current?.old && !draft.current.phone && step === "phone";
    return `\n${line(old ? "askOldPhone" : asking, lang.current, female())}`;
  };

  /** Answers something on the side, out loud, and then says what the half-made booking was asking. */
  const aside = (key: LineKey) => {
    const waiting = stillBooking()?.trim();
    say(line(key, lang.current, female()), waiting, waiting ? [waiting] : undefined);
    setMood(faceFor(key));
  };

  /** Whatever goes wrong while working out an answer, SOMA says so: it is never left "thinking". */
  const safely = (work: Promise<void>, mine: number) => void work.catch(() => { if (mine === newest.current) tell("checkFailed", stillBooking()); });

  /** One kind reply, all of it fixed wording, so it is instant and nothing unexpected is ever said. */
  const comfortReply = async (text: string, mine: number, atRisk: boolean) => {
    const c = (comfort.current ??= { turn: 0, history: [], atRisk: false, risk: 0 });
    c.atRisk = c.atRisk || atRisk;
    c.turn++;
    if (atRisk) c.risk += 1;
    c.history.push({ who: "patient", text: text.slice(0, 500) });
    const l = lang.current;
    let reply: string | null = null;
    if (atRisk) reply = selfHarmLine(c.risk, l, female());
    else if (c.turn === 1 && isUnwell(text)) reply = unwellLine(l, female());
    else reply = comfortLine(text, c.turn, l) ?? (c.turn === 1 ? startLine(l, female()) : keepGoingLine(c.turn - 1, l, female()));
    c.history.push({ who: "soma", text: reply });
    const last = c.turn >= COMFORT_TURNS;
    // warm words first; the way to real help follows (every second turn once the danger has been spoken of)
    const more = atRisk ? helpNumbers(l, c.risk > 1)
      : c.atRisk && c.turn % 2 === 0 ? helpNumbers(l, true)
      : c.turn % 3 === 0 || last ? humanHelp((await patientApi.getAccount().catch(() => null))?.organisation_name ?? null, l) : "";
    if (mine !== newest.current) return;
    if (last) comfort.current = null;
    if (voice.current) await prepareVoice(reply, voice.current);
    if (mine !== newest.current) return;
    say(reply, more, more ? [more] : undefined);
    setMood("calm");
  };

  /**
   * Asks before saying anything about a result: the patient may not be alone. A patient may have several reports, so
   * SOMA never picks one for them: it names the only one, or asks which one by its test and release date.
   */
  const offerSummary = async (mine: number) => {
    setThinking(true);
    const found = await Promise.all([reportsApi.getAll(), reportsApi.getVersions(), getTests().catch((): Test[] => [])]).catch(() => null);
    if (mine !== newest.current) return;
    if (!found) { tell("summaryFailed", stillBooking()); return; }
    const [all, versions, tests] = found;
    const ready = newestFirst(all.filter((r) => isStanding(r) && ["released", "amended"].includes(reportStatus(r, versions.find((v) => v.report_id === r.report_id)).key)));
    const choices = ready.flatMap((r): ReportChoice[] => {
      if (!isStanding(r)) return [];
      const test = tests.find((t) => t.order_id === r.order_id);
      return [{ reportId: r.report_id, released: r.released_at, name: test ? testName(test) : "genetic test" }];
    });
    if (!choices.length) { tell("noSummary", stillBooking()); show("reports"); return; }
    if (choices.length === 1) { confirmReport(choices[0]!); return; }
    offered.current = { pick: choices };
    const [question, lines] = askWhich(choices, lang.current);
    // the list is on the screen too: nobody should have to remember which tests they had
    say(question, undefined, lines);
    setView({ show: "pick", choices, turn: ++turn.current });
    setMood("waiting");
  };

  /** "This is about your Hereditary Cancer Panel report, released 12 Dec 2026." Then: shall I? */
  const confirmReport = (choice: ReportChoice) => {
    offered.current = { choice };
    const ask = line("askSummary", lang.current, female());
    say(namesReport(choice, lang.current), ask, [ask]);
    setMood(faceFor("askSummary"));
  };

  const giveSummary = async (choice: ReportChoice, mine: number) => {
    setThinking(true);
    let summary: ReportSummary;
    try {
      summary = await reportsApi.getSummary(choice.reportId);
    } catch (e) {
      if (mine !== newest.current) return;
      tell(e instanceof ApiError && [404, 410].includes(e.status) ? "noSummary" : "summaryFailed", stillBooking());
      show("reports");
      return;
    }
    if (mine !== newest.current) return;
    const report = toShort(summary);
    const question = line("askDetails", lang.current, female()); // a recorded line, so it stays by itself
    offered.current = { details: summary, choice };
    say(line("hereSummary", lang.current, female()), [...report, question].join("\n"), [...report, question]); // each sentence by itself: it is recorded ahead
    setMood("report");
  };

  const giveDetails = (summary: ReportSummary, choice: ReportChoice) => {
    setView({ show: "summary", summary, name: choiceLabel(choice), turn: ++turn.current });
    const all = toRead(summary);
    say(line("hereSummary", lang.current, female()), stillBooking(), all); // each sentence by itself: it is recorded ahead
    setMood("report");
  };

  const listTests = async (mine: number) => {
    setThinking(true);
    const found = await loadHospital(new AbortController().signal).catch(() => null);
    if (mine !== newest.current) return;
    const tests = found?.schedule?.tests ?? [];
    if (!found) { tell("checkFailed", stillBooking()); return; } // not the same as having no tests
    if (!tests.length) { tell("noTests", stillBooking()); return; }
    const booking = stillBooking();
    say(line("tests", lang.current, female()), tests.join("\n") + (booking ?? ""), [`${tests.join(". ")}.`, ...(booking ? [booking.trim()] : [])]);
    setMood("tests");
  };

  /** What it says when it is called and nothing else is asked. */
  const hello = () => { const help = line("canHelp", lang.current, female()); say(line("awake", lang.current, female()), help, [help]); setMood("waiting"); };

  /** "Hey Soma" brings up the hologram; while it is there, everything said is for it. Otherwise speech is ignored. */
  const heardAloud = (heard: string) => {
    if (mode === "hologram") { sendHeard(heard); return; }
    const rest = afterWake(heard);
    if (rest === null) return;
    forget(); setSuggesting(false); say(""); setMode("hologram"); setDim(true); voice.current = heyVoice();
    if (rest) sendHeard(rest); // "Hey Soma" alone: only the opening animation, then it listens in silence
  };

  /**
   * What the speech engine is told to expect. Left to guess, it can write a short English answer ("Doctor Rohan") as
   * Hindi-looking nonsense, so while SOMA is waiting for an answer in English it listens for English only.
   */
  const listenIn = (): Lang | "wake" => (chosen.current === "en" ? "wake" : lang.current === "hi" ? "hi" : draft.current || offered.current ? "wake" : "en");

  // whether the sentence being answered was said aloud (the speech engine can mishear it) or typed
  const byVoice = useRef(false);
  const spoke = useRef(false);
  const sendHeard = (text: string) => { byVoice.current = true; send(text); };

  const lastAsked = asked; // their message that the answer on screen is to

  /** `shown`: what to write as the patient's message, when they tapped a button instead of saying it. */
  const send = (said: string, shown?: string) => {
    spoke.current = byVoice.current; byVoice.current = false;
    const called = afterWake(said);
    // the appointment is on its way: another "yes" must not book twice, and its answer must not be lost
    if (saving.current && intentOf(called ?? said) !== "emergency") return;
    // in the chat, the last exchange moves up to make room for this one
    if ((mode === "chat" || mode === null) && answer.text) setLog((now) => (now[now.length - 1]?.turn === answer.turn ? now : [...now, { turn: answer.turn, asked: lastAsked, text: answer.text }].slice(-30)));
    // "no thank you" to a question is an answer, and "that's all" can end a phone number
    const answering = (offered.current && /\bno,? thank|नहीं,? (धन्यवाद|शुक्रिया)/i.test(called ?? said)) || (draft.current?.part && /that'?s all|that is all/i.test(called ?? said));
    // "I want to die, goodbye" is not a goodbye
    if (!answering && intentOf(called ?? said) !== "emergency" && saysGoodbye(called ?? said)) {
      if (mode === "assistant") { close(); return; }
      if (mode === "hologram") {
        // a wink and a wave, and then it goes, unless they say something else first
        const leaving = ++newest.current;
        draft.current = null; offered.current = null; clear(); setMood(/good ?night|शुभ रात्रि/i.test(said) ? "night" : "goodbye");
        setTimeout(() => { if (leaving === newest.current) close(); }, 1400);
        return;
      }
      // in the chat the window stays, with its history
      lang.current = chosen.current ?? languageOf(said, lang.current);
      newest.current++; draft.current = null; offered.current = null; setAsked(shown ?? said); clear(); tell("bye");
      return;
    }
    // "when is my appointment?": answered from the appointments kept on this device
    if (!draft.current && patient && asksMyAppointment(called ?? said)) {
      lang.current = chosen.current ?? languageOf(called ?? said, lang.current);
      newest.current++; setAsked(shown ?? said); clear();
      const saved = savedAppointments(patient.patient_id);
      if (!upcoming(saved, new Date()).length && memory.current.booked) { tell("recallBooked", memory.current.booked); return; } // just booked, in this chat
      const lines = appointmentAnswer(saved, new Date(), lang.current).split("\n");
      say(lines[0]!, lines.slice(1).join("\n") || undefined, lines.slice(1));
      return;
    }
    // "make it dark", "turn on the light mode": the page changes, whichever way they are talking to SOMA
    const look = intentOf(called ?? said) === "emergency" ? null : lookAsked(called ?? said);
    if (look) {
      lang.current = chosen.current ?? languageOf(called ?? said, lang.current);
      newest.current++; setAsked(shown ?? said); clear();
      const hi = lang.current === "hi";
      if (look === theme) say(hi ? (look === "dark" ? "डार्क मोड पहले से चालू है।" : "लाइट मोड पहले से चालू है।") : `It's already in ${look} mode.`);
      else { setTheme(look); say(hi ? (look === "dark" ? "डार्क मोड चालू कर दिया।" : "लाइट मोड चालू कर दिया।") : `Done. ${look === "dark" ? "Dark" : "Light"} mode is on.`); }
      return;
    }
    // "switch to the visual assistant": move to the way of talking they asked for
    const way = intentOf(called ?? said) === "emergency" ? null : switchTo(called ?? said);
    if (way) {
      const here = mode === "assistant" ? "visual" : mode === "hologram" ? "voice" : mode === "chat" ? "chat" : null;
      lang.current = chosen.current ?? languageOf(called ?? said, lang.current);
      if (way === here) {
        newest.current++; setAsked(shown ?? said); clear();
        say(lang.current === "hi" ? "मैं यहीं हूँ। बताइए, क्या करूँ?" : "I'm right here. What would you like?");
        return;
      }
      newest.current++; draft.current = null; offered.current = null;
      if (way === "visual") openAssistant(); else if (way === "voice") openVoice(); else openChat();
      return;
    }
    setDim(true); // they are speaking to it
    if (mode === "hologram" && quietRoom.current.text && quietRoom.current.until > performance.now()) setInterrupted(true);
    const wanted = languageAsked(called ?? said);
    if (wanted) {
      newest.current++; chosen.current = lang.current = wanted; setAsked(called ?? said); clear();
      const sentence = line(wanted === "en" ? "speakEnglish" : "speakHindi", wanted, female());
      const waiting = stillBooking()?.trim(); // a half-made booking carries on, in the new language
      say(sentence, waiting, waiting ? [waiting] : undefined);
      setMood("language");
      return;
    }
    // calling it again starts afresh: whatever it was in the middle of asking is dropped
    if (called === "") { forget(); lang.current = chosen.current ?? languageOf(said, "en"); setAsked(said); hello(); return; }
    const text = called ?? said;
    const mine = ++newest.current;
    lang.current = chosen.current ?? languageOf(text, lang.current);
    setAsked(shown ?? text);
    clear();
    const intent = intentOf(text);
    const asked = offered.current;
    offered.current = null;
    // "which report?": answered with its number, its test's name or its date. Asked again until it is clear
    if (asked && "pick" in asked && intent !== "emergency") {
      const picked = pickReport(text, asked.pick);
      if (picked) { confirmReport(picked); return; }
      if (yesOrNo(text) === "no" || intent === "thanks") { tell("summaryDeclined", stillBooking()); show("reports"); return; }
      if (["other", "meaning", "reports", "advice", "repeat"].includes(intent)) {
        offered.current = asked;
        const [, lines] = askWhich(asked.pick, lang.current);
        say(lang.current === "hi" ? "माफ़ कीजिए, कौन-सी रिपोर्ट? उसका नंबर, टेस्ट का नाम या तारीख़ बताइए।" : "Sorry, which report? Say its number, its test's name or its date.", undefined, lines);
        setView({ show: "pick", choices: asked.pick, turn: ++turn.current });
        return;
      }
    }
    // "my reports are not bad": a feeling shared, not a request to open them
    if (intent === "reports" && /^\W*(my )?(reports?|results?|tests?)( (are|is))? (not bad|fine|good|ok|okay)\W*$/i.test(text)) { tell("glad"); return; }
    if (intent === "emergency") {
      draft.current = null; setSmall(false);
      // talk of ending their life gets a warm answer and SOMA stays with them; any other emergency is the plain instruction
      if (talksOfSelfHarm(text)) { safely(comfortReply(text, mine, true), mine); return; }
      tell("emergency"); return;
    }
    if (comfort.current) {
      if (feelsBetter(text)) { comfort.current = null; say(betterLine(lang.current, female())); setMood("calm"); return; }
      // something to be done ends the comfort and is done; everything else is still the patient talking
      if (!stillTalking(intent, text) || pageAsked(text)) comfort.current = null;
      else { safely(comfortReply(text, mine, false), mine); return; }
    }
    // frightened, sad or shocked, often by a report: no menu, no facts. SOMA listens
    if (stillTalking(intent, text) && isDistressed(text) && !draft.current) { safely(comfortReply(text, mine, false), mine); return; }
    // cross with SOMA, and asking for nothing else: say sorry. Whatever it was waiting for is still waiting
    if (intent === "other" && isScolding(text) && !/\bcancel\b|कैंसल/i.test(text)) { offered.current = asked; aside("sorry"); return; }
    if (ASKS_SKILLS.test(text)) { introduce(null, female()); return; }
    if (intent === "no_booking") { draft.current = null; tell("cancelled"); return; }
    // only ever the patient's own records
    if (asksForSomeoneElses(text)) {
      const sentence = lang.current === "hi" ? "मैं सिर्फ़ आपकी अपनी रिपोर्ट और टेस्ट दिखा सकता हूँ। किसी और की जानकारी के लिए वे खुद अपने अस्पताल से संपर्क करें।" : "I can only show your own reports and tests. Someone else needs to contact their own hospital for theirs.";
      say(sentence, stillBooking());
      return;
    }
    // "show me the number", "where is the hospital?": said, and put on the screen. A half-made booking carries on
    const wantsContact = contactAsked(text, draft.current?.step === "phone");
    if (wantsContact) {
      const there = pageAsked(text);
      if (there && !draft.current) { setSmall(true); setDim(false); navigate(there.to); }
      safely(giveContact(wantsContact, mine), mine);
      return;
    }
    // about whatever is in front of them: read the page and answer
    if (!draft.current && asksAboutThisScreen(text)) { safely(explainIt(text, "other", mine), mine); return; }
    // "my hearing test got cancelled, why?": answered from the records. "go to the timeline and ..." goes there too
    if (!draft.current && intent !== "change_booking" && saysSomethingWentWrong(text)) {
      const there = pageAsked(text);
      if (there) { setSmall(true); setDim(false); navigate(there.to); }
      safely(explainIt(text, intent, mine), mine);
      return;
    }
    // half way through a booking, "change the time" is about that one; "reschedule" is about one already made
    if (intent === "change_booking" && (!draft.current || /reschedul|postpone/i.test(text))) { draft.current = null; tell("changeBooking", memory.current.booked); return; }
    if (intent === "human") { aside("human"); return; }
    if (intent === "help") { if (draft.current) aside("helpBooking"); else introduce(null, female()); return; }
    if (intent === "hours") { if (!draft.current) offered.current = { booking: true }; aside("hours"); return; }
    // "read it out": everything in the last answer, out loud
    const written = answer.text.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!asked && asksToReadOut(text) && written.length) { say(written[0]!, written.slice(1).join("\n") || undefined, written.slice(1)); return; }
    if (!draft.current && !asked) {
      if (HOW_ARE_YOU.test(text) && text.split(/\s+/).length <= 6) { tell("imWell"); return; }
      const mood = FEELING.exec(text)?.groups?.mood;
      if (mood) { tell(/not|bad|sick|unwell|worried/i.test(mood) ? "sorryToHear" : "glad"); return; }
    }
    const page = pageAsked(text);
    // asking to go somewhere else also leaves a half-made booking
    if (page) { draft.current = null; setSmall(true); setDim(false); navigate(page.to); tell("goingTo", mode === "assistant" || mode === "chat" ? page.name : undefined); return; }
    if (asked && "booking" in asked) {
      const reply = yesOrNo(text);
      if (reply === "yes") { void book("book an appointment", false, mine); return; }
      if (reply === "no" || /\bno,? thank/i.test(text)) { tell("cancelled"); return; }
    } else if (asked && !("pick" in asked) && ["other", "thanks", "meaning"].includes(intent)) {
      const reply = yesOrNo(text);
      if (reply === "no" || intent === "thanks" && /\bno\b|नहीं/i.test(text)) {
        const ended = "details" in asked;
        tell(ended ? "summaryEnd" : "summaryDeclined", stillBooking()); show("reports");
        if (ended && !draft.current) offered.current = { booking: true };
        return;
      }
      // "show me" or "tell me more" means the report. "show me something else" does not
      if (reply === "yes" || (/\b(read|show|tell|full|details|more)\b|पढ़|सुना|बता|दिखा|पूरी/i.test(text) && (text.trim().split(/\s+/).length <= 3 || mentionsReport(text)))) {
        if ("details" in asked) giveDetails(asked.details, asked.choice); else safely(giveSummary(asked.choice, mine), mine);
        return;
      }
    }
    // the question it repeats is still waiting for its answer
    if (intent === "repeat") { offered.current = asked; setAnswer((last) => ({ ...last, turn: ++turn.current })); return; }
    if (intent === "recall") {
      if (draft.current) tell("recallDraft", summary(draft.current, lang.current) + (stillBooking() ?? ""));
      else if (memory.current.booked) tell("recallBooked", memory.current.booked);
      else tell("recallNone");
      return;
    }
    if (intent === "menu") {
      tell("menu");
      setMenu(true);
      if (/form|फ़ॉर्म|फॉर्म/i.test(text)) show("booking", text);
      return;
    }
    // "who is free tomorrow?" is about booking, not a question to explain
    if (wantsAnyDoctor(text) && (draft.current || intent === "booking")) { void book(text, false, mine); return; }
    // "I want to book this timing", "2 pm": about the appointment, never a question about what is on the page
    if (answersBooking(text, draft.current !== null)) { void book(text, false, mine); return; }
    // in the middle of booking, only a real question is explained; a statement ("Thursday will work for me") is an answer
    if (["other", "meaning", "advice", "tests_offered", "reports", "booking"].includes(intent) && (!draft.current || isQuestion(text)) && asksToExplain(text, intent === "advice")) { safely(explainIt(text, intent, mine), mine); return; }
    // in the middle of booking, an answer belongs to the booking unless it is clearly a different question
    const elsewhere = isAboutSomethingElse(text) && isQuestion(text) && !parseDate(text) && !parseTime(text) && !namedDoctor(text, clinic.current?.doctors ?? []) && parseChoice(text, 5) === null;
    if (draft.current && !elsewhere && !["advice", "word", "meaning", "reports", "tests_offered"].includes(intent)) { void book(text, false, mine); return; }
    if (intent === "other") safely(guess(text, mine), mine);
    else if (intent === "reports" || intent === "meaning") safely(aboutReport(intent, text, mine), mine);
    else respond(intent, text, mine);
  };

  const giveContact = async (wanted: Wanted, mine: number) => {
    setThinking(true);
    const contact = await loadContact();
    if (mine !== newest.current) return;
    const [first, ...rest] = contactAnswer(contact, wanted, lang.current);
    // on the screen: only what they asked for
    if (hasWanted(contact, wanted)) setView({ show: "contact", contact, wanted, turn: ++turn.current });
    void sayWithVoice(mine, first!, [rest.join(" "), stillBooking()].filter(Boolean).join("\n"), rest.length ? inPassages(rest) : []);
  };

  /** A request for a report: if it is about one test, only that test is answered about, ready or not. */
  const aboutReport = async (intent: "reports" | "meaning", text: string, mine: number) => {
    setThinking(true);
    const found = await Promise.all([getTests(), reportsApi.getAll(), reportsApi.getVersions()]).catch(() => null);
    if (mine !== newest.current) return;
    const test = found && whichTest(text, found[0], pathname);
    if (!found || !test) { respond(intent, text, mine); return; }
    const [, all, versions] = found;
    const report = newestFirst(all.filter((r) => isStanding(r) && r.order_id === test.order_id && ["released", "amended"].includes(reportStatus(r, versions.find((v) => v.report_id === r.report_id)).key)))[0];
    if (!report && ["cancelled", "qc_failed"].includes(testStatus(test).key)) {
      // "it was cancelled" alone leaves the patient stuck: say the reason is not known and who to ask
      const account = await patientApi.getAccount().catch(() => null);
      if (mine !== newest.current) return;
      const [opening, ...more] = aboutTrouble([test], account, lang.current);
      void sayWithVoice(mine, opening!, more.join(" "), inPassages(more));
    } else if (!report) {
      const status = testStatus(test);
      tell("notReady", [`${testName(test)}: ${status.label}.`, status.key === "report_released" ? "" : status.description, stillBooking()].filter(Boolean).join("\n"));
    } else if (intent === "meaning") {
      confirmReport({ reportId: report.report_id, released: report.released_at, name: testName(test) });
    } else {
      tell("report", stillBooking());
      if (WANTS_FILE.test(text)) setMood("download");
      show("reports", "", test.order_id);
    }
  };

  /** "What is a hearing loss panel?": the model reads the page and explains. Without it, SOMA answers as it would have. */
  const explainIt = async (text: string, intent: Intent, mine: number) => {
    setThinking(true);
    if (asksTestCount(text)) {
      const list = await getTests().catch(() => null);
      if (mine !== newest.current) return;
      if (list) {
        const [total, each] = countOfTests(list.map((t) => testStatus(t).label), lang.current);
        void sayWithVoice(mine, total, [each, stillBooking()].filter(Boolean).join("\n"), each ? [each] : []);
        return;
      }
    }
    // Everything SOMA can know, gathered in the background: the page in front of the patient, their tests, their reports
    // and who their hospital is
    const shown = pageText().slice(0, 3000);
    const [list, account, reportList] = await Promise.all([getTests().catch(() => null), patientApi.getAccount().catch(() => null), reportsApi.getAll().catch(() => [])]);
    if (mine !== newest.current) return;
    // why something was cancelled or failed is never left to the model, which would invent a reason
    const trouble = list && troubleAnswer(text, list, pathname, account, lang.current, reportList);
    if (trouble) {
      const [opening, ...more] = trouble;
      void sayWithVoice(mine, opening!, [more.join(" "), stillBooking()].filter(Boolean).join("\n"), more.length ? inPassages(more) : []);
      return;
    }
    const progress = list && progressAnswer(text, list, pathname, lang.current);
    if (progress) {
      const [opening, ...more] = progress;
      void sayWithVoice(mine, opening!, [more.join(" "), stillBooking()].filter(Boolean).join("\n"), more.length ? inPassages(more) : []);
      return;
    }
    // the name only: the model must not hand out the number or address unasked
    const contact = account ? `CONTACT: The patient's hospital is ${account.organisation_name}.` : "";
    const tests = sortTests(list ?? [], "newest").map((t, n) => {
      const status = testStatus(t);
      return `${n + 1}. ${testName(t)} (ref ${shortRef(t.order_id)}): ${status.label}. Ordered ${formatDate(t.created_at)}.${t.cancelled_at ? ` Cancelled ${formatDate(t.cancelled_at)}.` : ""} ${status.description}`;
    }).join("\n");
    // and their reports, with the notice a withdrawn one carries, so "why was it withdrawn?" can be answered
    const theirReports = await reportsApi.getVersions().then((versions) => newestFirst(reportList).map((r, n) => {
      const status = reportStatus(r, versions.find((v) => v.report_id === r.report_id));
      return `${n + 1}. Report ref ${shortRef(r.report_id)}, released ${formatDate(r.released_at)}: ${status.label}. ${isStanding(r) ? "" : `Withdrawn ${formatDate(r.withdrawn_at)}. `}${status.description}`;
    }).join("\n"), () => "");
    const known = [contact, shown && `ON THE SCREEN NOW:\n${shown}`, tests && `THE PATIENT'S TESTS (${tests.split("\n").length} in total), newest first:\n${tests}`, theirReports && `THE PATIENT'S REPORTS, newest first:\n${theirReports}`].filter(Boolean).join("\n\n");
    const found = await speech.explain(text, known, lang.current).then((r) => String(r?.answer ?? "").trim(), () => "");
    if (mine !== newest.current) return;
    const [first, ...rest] = found.split(/(?<=[.!?।])\s+/);
    if (!first) { respond(intent, text, mine); return; }
    const warning = needsWarning(text) ? [line("mayBeWrong", lang.current, female())] : [];
    void sayWithVoice(mine, first, [rest.join(" "), ...warning, stillBooking()].filter(Boolean).join("\n"), [...(rest.length ? inPassages(rest) : []), ...warning]);
  };

  /** The rules did not recognise it, so the model is asked what was meant. Without one, SOMA says what it can do. */
  const guess = async (text: string, mine: number) => {
    setThinking(true);
    const guessed = await speech.understand(text).then((r) => GUESSABLE.find((i) => i === r.intent), () => undefined);
    // the model calls many things it cannot place "reports", which puts them on the screen. Only believe it if the
    // patient mentioned one
    const found = guessed === "reports" && !mentionsReport(text) ? undefined : guessed;
    if (mine !== newest.current) return;
    if (found === "emergency") tell("emergency");
    else if (found === "menu") { tell("menu"); setMenu(true); }
    // a whole sentence the rules do not know still gets a real answer, not the list of what SOMA can do
    // (a long sentence heard aloud that is not a question may be a mishearing, so it is not guessed at)
    else if (!found && (isQuestion(text) || (text.trim().split(/\s+/).length >= 4 && !spoke.current))) safely(explainIt(text, "other", mine), mine);
    else if (found === "reports" || found === "meaning") safely(aboutReport(found, text, mine), mine);
    else respond(found ?? "other", text, mine);
  };

  const respond = (intent: Intent, text: string, mine: number) => {
    // a side question does not throw away a half-made booking
    if (intent === "advice") { if (!draft.current) offered.current = { booking: true }; tell("advice", stillBooking()); }
    else if (intent === "word") say(explain(text, lang.current) ?? line("other", lang.current, female()), stillBooking());
    else if (intent === "meaning") safely(offerSummary(mine), mine);
    else if (intent === "reports") { tell("report", stillBooking()); if (WANTS_FILE.test(text)) setMood("download"); show("reports"); }
    else if (intent === "tests_offered") safely(listTests(mine), mine);
    else if (intent === "booking" || intent === "free_consultation") void book(text, intent === "free_consultation", mine);
    else if (intent === "greeting") {
      if (voice.current) say(greeting(NAMES[voice.current], lang.current));
      else tell(/who are you|your name|कौन/i.test(text) ? "whoAmI" : "chatGreeting");
      if (/good morning|सुप्रभात/i.test(text)) setMood("morning");
    }
    else if (intent === "thanks") tell("thanks");
    // not understood: if it was said aloud it may be a mishearing of something urgent
    else tell("other", spoke.current ? line("emergencyIfSo", lang.current, female()) : undefined);
  };

  /** Asked from the bar or from a suggestion: the answer drops down under the bar. Closing it keeps the conversation. */
  const askInWriting = (text: string) => {
    setSuggesting(false);
    setMode("chat");
    send(text);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const text = question.trim();
    if (!text) return;
    setQuestion("");
    if (mode === "assistant") send(text); else askInWriting(text);
  };

  const choose = (text: string) => { draft.current = null; send(text); };

  const openPicker = () => { close(); setSuggesting(false); setPicking(true); };
  const openChat = () => { setPicking(false); setLog([]); forget(); setMode("chat"); say(line("canHelp", lang.current, false)); };
  /** The hologram, listening: the same as saying "Hey Soma", which this also switches on. */
  const openVoice = () => {
    setPicking(false); forget(); say(""); setHeySoma(true); setMode("hologram"); setDim(true); voice.current = heyVoice();
    // nothing is said and no face is pulled: the opening animation plays, and it listens until they speak
  };

  /** Buttons for the likely replies, so the chat can be tapped through: [what is written on it, what it says]. */
  const replies = (): Array<[string, string]> => {
    const d = draft.current;
    if (offered.current && "pick" in offered.current) return []; // the list of reports is on the screen, each one a button
    if (offered.current) return [["Yes", "yes"], ["No", "no"]];
    if (d?.step === "doctor") return [...(clinic.current?.doctors ?? []).map((doctor): [string, string] => [doctor.name, doctor.name]), ["Anyone free", "anyone"]];
    if (d?.step === "time" && d.offered) {
      // all on one day: the time is enough
      const oneDay = d.offered.every((slot) => slot.split("T")[0] === d.offered![0]!.split("T")[0]);
      return d.offered.map((slot, i) => {
        const who = clinic.current?.doctors.find((doctor) => doctor.doctor_id === d.offeredBy?.[i]);
        const when = oneDay ? slot.split("T")[1]! : slotText(slot);
        return [who ? `${when}, ${who.name}` : when, `number ${i + 1}`];
      });
    }
    if (d?.step === "phone" && d.old && !d.phone) return [["Use old number", "old number"], ["New number", "new number"]];
    if (d?.step === "confirm") return [["Yes, book it", "yes"], ["Don't book", "cancel"]];
    if (!d && !asked && !menu && !view) return [["Book appointment", "Book an appointment"], ["My reports", "Show my reports"], ["Tests offered", "Which tests can I take?"]];
    return [];
  };

  const panel = (
    <>
      {menu && (
        <div className="soma-chips" role="group" aria-label="Things SOMA can do">
          <button type="button" onClick={() => choose("Show my reports")}>My reports</button>
          <button type="button" onClick={() => choose("Book an appointment")}>Book appointment</button>
          <button type="button" onClick={() => choose("Which tests can I take?")}>Tests offered</button>
        </div>
      )}
      {view && (
        <div className="soma-panel" key={view.turn}>
          {view.show === "summary" ? <SomaSummary summary={view.summary} name={view.name} />
            : view.show === "pick" ? (
              <ol className="soma-pick" aria-label="Your reports">
                {view.choices.map((c, n) => (
                  <li key={c.reportId}>
                    <button type="button" onClick={() => send(String(n + 1), choiceLabel(c))}>
                      <span className="soma-pick-n" aria-hidden="true">{n + 1}</span>
                      <span><strong>{c.name}</strong><br />Released {releasedOn(c.released)}</span>
                    </button>
                  </li>
                ))}
              </ol>
            )
            : view.show === "contact" ? <SomaContact contact={view.contact} wanted={view.wanted} />
            : view.show === "reports" ? <SomaReports orderId={view.orderId} />
            : <SomaServices show={view.show} question={view.question} free={false} onBook={() => show("booking")} />}
        </div>
      )}
    </>
  );
  const typing = (
    <form onSubmit={submit}>
      <label htmlFor="soma-question">Your question</label>
      <textarea id="soma-question" rows={2} maxLength={500} value={question} onChange={(e) => setQuestion(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
      <button type="submit" className="soma-button" disabled={!question.trim()}>Ask SOMA<Icon name="next" size={18} /></button>
    </form>
  );

  return (
    <section className={mode === "chat" || suggesting ? "soma-search open" : "soma-search"} aria-label="SOMA"
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setSuggesting(false); }}>
      <div className="soma-row">
      <form className="soma-field" onSubmit={submit}>
        <img src={MARK} width={36} height={36} alt="" />
        <input ref={bar} type="text" maxLength={500} autoComplete="off" aria-label="Ask SOMA a question" placeholder="Ask SOMA about your tests"
          value={fullScreen ? "" : question} onChange={(e) => setQuestion(e.target.value)}
          onFocus={() => setSuggesting(true)} onClick={() => setSuggesting(true)} />
        <kbd aria-hidden="true">/</kbd>
        <button type="submit" aria-label="Ask SOMA"><Icon name="next" size={20} /></button>
      </form>
      {/* a round orb that opens into a pill now and then, with two dots that peek out from behind it */}
      <span className="soma-orb-wrap">
        <i className="soma-peek a" aria-hidden="true" /><i className="soma-peek b" aria-hidden="true" />
        <button type="button" ref={orb} className="soma-orb" aria-haspopup="dialog" aria-expanded={picking} onClick={openPicker}>
          <img src={`${import.meta.env.BASE_URL}brand/soma-hologram.svg`} width={360} height={480} alt="" /><span className="soma-orb-name">Assistants</span>
        </button>
      </span>
      </div>
      {picking && <SomaPicker onChat={openChat} onVisual={() => { setPicking(false); openAssistant(); }} onVoice={openVoice} onClose={() => setPicking(false)} who={chosenName} />}
      {wake && mode !== "assistant" && (
        // listening for "Hey Soma", with nothing on the screen (the browser itself shows that the microphone is in use)
        <div className="sr-only">
          <SomaListen onText={heardAloud} language={() => (mode === "hologram" ? listenIn() : "wake")} saying={quietRoom} unavailable={microphoneBlocked}
            onBusy={(busy) => setHearing(busy && mode === "hologram")} onTalking={setUserTalking} />
        </div>
      )}
      {mode === "hologram" && (
        <SomaHologram character={hologramVoice} answer={answer} thinking={thinking || hearing} panel={panel} showing={menu || view !== null} dim={dim}
          booking={draft.current !== null || offered.current !== null} engaged={asked !== ""} userTalking={userTalking} mood={mood} interrupted={interrupted}
          onSpeaking={(text, seconds) => { quietRoom.current = { text, until: performance.now() + seconds * 1000 + 600 }; }} onClose={close} />
      )}
      {suggesting && mode === null && !question && (
        // the press must not take focus from the bar, or the list would close before the choice is made
        <div className="soma-suggest" role="group" aria-label="Suggested questions" onMouseDown={(e) => e.preventDefault()}>
          {SUGGESTIONS.map((s) => <button type="button" key={s} onClick={() => askInWriting(s)}>{s}</button>)}
          <button type="button" onClick={openAssistant}>Help assistant (Visual)<small>{chosenName ? `Talk to ${chosenName}` : "Talk to Ved or Ira"}</small></button>
          {!wake && <button type="button" onClick={() => { setHeySoma(true); setSuggesting(false); }}>Turn on “Hey Soma”<small>Allow the microphone once</small></button>}
        </div>
      )}
      {mode === "chat" && (
        <>
          <div className="soma-scrim" aria-hidden="true" onClick={() => setMode(null)} />
          <div className="soma-chat">
            <div className="soma-chat-head">
              <div className="soma-chat-bar">
                <span className="soma-chat-orb" aria-hidden="true"><i /><i /></span>
                <div className="soma-chat-name"><h2>SOMA</h2><small>Your genetics assistant</small></div>
                <button type="button" onClick={openAssistant}>Help assistant (Visual)</button>
                <button type="button" className="soma-chat-close" aria-label="Close" onClick={() => { setMode(null); orb.current?.focus(); }}>×</button>
              </div>
              <div className="soma-chat-glow" aria-hidden="true" />
            </div>
            <div className="soma-chat-body" ref={chatEnd}>
              {log.map((m) => (
                <div key={m.turn} className="soma-earlier">
                  {m.asked && <p className="soma-mine">{m.asked}</p>}
                  <p className="soma-said">{m.text}</p>
                </div>
              ))}
              <div aria-live="polite">
                {asked && <p className="soma-mine soma-asked"><span className="sr-only">You asked: </span>{asked}</p>}
                {thinking
                  ? <p className="soma-thinking"><img src={`${import.meta.env.BASE_URL}brand/soma-mark-thinking.svg`} width={56} height={56} alt="SOMA is thinking" /></p>
                  : answer.text && <p className="soma-said soma-answer">{answer.text}</p>}
              </div>
              {!thinking && replies().length > 0 && (
                <div className="soma-replies" role="group" aria-label="Quick replies">
                  {replies().map(([label, says]) => <button type="button" key={label} onClick={() => send(says, label)}>{label}</button>)}
                </div>
              )}
              {panel}
              <p className="soma-chat-note">AI assistant, not a doctor. <Link to="/portal/support">Contact your hospital</Link></p>
            </div>
            <div className="soma-chat-foot">
              <form className="soma-chatbox" onSubmit={submit}>
                <input ref={chatInput} type="text" maxLength={500} autoComplete="off" aria-label="Type your message" placeholder="Ask SOMA" value={question} onChange={(e) => setQuestion(e.target.value)} />
                <button type="submit" aria-label="Send"><Icon name="next" size={20} /></button>
              </form>
              <SomaMic onText={sendHeard} language={() => { const heard = listenIn(); return heard === "wake" ? "en" : heard; }} />
            </div>
          </div>
        </>
      )}
      {mode === "assistant" && (
        <SomaStage character={character} answer={answer} asked={asked} panel={panel} typing={typing} onChoose={meet} onHeard={sendHeard} language={listenIn} saying={quietRoom} thinking={thinking} onClose={() => { close(); orb.current?.focus(); }} small={inCorner} onSmall={setSmall} />
      )}
    </section>
  );
}
