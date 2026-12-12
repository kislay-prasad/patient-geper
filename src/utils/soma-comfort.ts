// When a patient is frightened, upset or in despair, often after seeing a report, SOMA stops being a menu and keeps them company
// for a while. It LISTENS and is kind. It never says what a result means, never promises it will be fine, never gives health advice.
// If they speak of ending their life it says so plainly and points to people who can help. Every opening line is fixed wording.
// A local model may write the replies that follow, but only through `safeComfort`, and the fixed lines take over if it is down.
import type { Lang } from "./soma-words";

/** Talk of ending their own life or hurting themselves. Wide on purpose: missing one is far worse than a kind word too many. */
export const SELF_HARM_WORDS = [
  "(hurt|harm|kill|cut)(ing|ting)? myself", "suicid", "end(ing)? my life", "end it all", "\\b(want|wish|going to try) to die\\b", "\\bwanna die\\b",
  "(don'?t|do not|no longer) want to (live|be alive|go on|exist)", "wish i (was|were) dead", "no point (in )?(living|being alive|going on)", "better off (dead|without me)",
  "can'?t (go on|do this anymore|take (it|this) anymore)", "no reason to (live|go on)", "(life|living) is (not worth|pointless|meaningless)", "give up on (life|living)",
  "take my own life", "(take|took|taking|swallow(ed)?) (too many|all (of )?(my|the)) (pills?|tablets?)",
  "marna (chahta|chahti|hai)", "jeena nahi", "khudkushi", "jaan de (dunga|dungi|du)", "zindagi (khatam|se thak)",
  "आत्महत्या", "खुदकुशी", "खुद को (नुकसान|चोट)", "मरना चाहत", "मर जाना चाहत", "जान दे दू", "जीना नहीं चाहत", "जीने का मन नहीं", "ज़िंदगी (खत्म|से थक)", "जिंदगी (खत्म|से थक)", "मरने (का मन|को जी)",
];
const SELF_HARM = new RegExp(SELF_HARM_WORDS.join("|"), "i");
export const talksOfSelfHarm = (text: string) => SELF_HARM.test(text);

// Frightened, sad, shocked, hopeless: not angry with SOMA (that is `isScolding`) and not asking for a fact.
const NOT_DISTRESS = /\b(don'?t|do not|no need to|not|never) (be |to )?(worry|worried|scared|afraid|upset|sad)\b|\bno worries\b|\bworry[- ]free\b|चिंता (मत|न) |फिक्र (मत|न) /i;
const DISTRESS = new RegExp([
  "\\b(i'?m|i am|i feel|i was|feeling|feel|so|very|really|too)\\s+(so |very |really |extremely |terribly |totally )?(scared|afraid|frightened|terrified|worried|anxious|nervous|upset|sad|depressed|devastated|heartbroken|shattered|shocked|stressed|overwhelmed|hopeless|helpless|lonely|alone|numb|panick?ing|crying|broken|lost|miserable|distressed|low|down)\\b",
  "\\b(scared|afraid|terrified|frightened) (of|about|to)\\b", "\\bi('?m| am) (so )?(worried|scared|afraid) (about|that|of|for)\\b",
  "\\bi (don'?t|do not|am not|'?m not|am n'?t) (feel|feeling) (well|good|okay|ok|right|great)\\b", "\\bnot feeling (well|good|okay|ok|right|myself)\\b", "\\bi (feel|am feeling) (sick|unwell|terrible|awful|bad|horrible|weak|dizzy|empty)\\b", "\\bi('?m| am) (not (okay|ok|alright|all right)|unwell)\\b",
  "\\bi (can'?t|cannot) (cope|handle (this|it)|take (this|it)|stop (crying|thinking)|sleep|eat)\\b", "\\bi ?('m| am)? ?crying\\b", "\\bcrying\\b",
  "\\bwhy (me|us|did this happen to me)\\b", "\\bwhat (will|am i going to|do i) do now\\b", "\\bi (don'?t|do not) know what to do\\b", "\\bi('?m| am) (so )?(lost|confused and scared)\\b",
  "\\bi (feel|am) (like )?(giving up|falling apart|breaking down|losing (it|hope))\\b", "\\b(lost|losing) (all )?hope\\b", "\\bfeel(ing)? (so )?(alone|empty|hopeless)\\b",
  "\\bmy (life|world) is (over|ruined|finished|falling apart)\\b", "\\bi('?m| am) going to (die|lose)\\b", "\\bi (need|want) (someone|somebody) to (talk|listen)\\b", "\\bi just need to (talk|cry|vent)\\b",
  "\\bi('?m| am) (so )?(afraid|scared) (to|of) (open|see|read|look)\\b", "\\bi (don'?t|do not) want to (see|read|open|look at) (it|this|the report|my report)\\b",
  // Hindi, and Hindi in English letters
  "डर (लग|रहा|रही|गया|गई)", "डरा हुआ|डरी हुई", "घबरा", "तबियत (ठीक )?नहीं|तबीयत (ठीक )?नहीं", "ठीक नहीं (लग|हूँ|हूं)", "अच्छा नहीं लग", "मन (ठीक )?नहीं", "चिंता (हो|में|है)", "फिक्र (हो|में|है)", "परेशान", "दुखी", "उदास", "निराश", "हताश", "रो (रहा|रही|पड़|दिया|दी)", "रोना आ", "टूट (गया|गई|चुका|चुकी)",
  "हिम्मत (नहीं|टूट|हार)", "अकेला|अकेली", "बहुत बुरा लग", "सदमा|सदमे", "समझ नहीं आ रहा (क्या|कि)", "क्या करूँ|क्या करूं", "मेरे साथ ही क्यों", "तनाव",
  "\\b(dar|darr) (lag|raha|rahi)", "ghabra", "tabiyat (theek )?nahi", "theek nahi (lag|hoon)", "accha nahi lag", "man (theek )?nahi", "\\b(chinta|fikr) (ho|hai|mein)", "pareshan", "dukhi", "udaas|udas", "\\bro (raha|rahi|pada|padi)", "\\btoot (gaya|gayi)", "himmat (nahi|toot)",
].join("|"), "i");
export const isDistressed = (text: string) => DISTRESS.test(text) && !NOT_DISTRESS.test(text);

/** They say they are better, or ask to go back to what they were doing: comfort mode ends, warmly. */
export const feelsBetter = (text: string) =>
  /\b(i('?m| am)|i feel|feeling) (ok|okay|fine|better|alright|calmer|good now)\b|\b(that|this) (helped|helps)\b|\bthank(s| you)\b.*\b(better|help)|\bback to (my )?(reports?|tests?|what)\b|\blet'?s (go back|move on|carry on)\b|\bi'?m done( talking)?\b|\bthat'?s enough\b|\bno more (talking|please)\b|अब (ठीक|बेहतर) हूँ|अब (ठीक|बेहतर) लग|ठीक हूँ|अच्छा लग रहा|बस (रहने दो|इतना)|रिपोर्ट पर वापस/i.test(text);

/**
 * Whether what they said is still just them talking, as opposed to asking for something to be done. "I'm scared about my report" is
 * the first, though the word "report" is in it; "show me my report" is the second, however upset they sound.
 */
export const stillTalking = (intent: string, text: string): boolean =>
  ["other", "advice", "meaning", "greeting", "thanks", "word", "tests_offered"].includes(intent) ||
  (intent === "reports" && !/^\W*(please |can you |could you |just )?(show|open|download|get|print)\b|\bshow me\b|\bwhere('s| is)\b|दिखा|खोलो|डाउनलोड/i.test(text));

export const COMFORT_TURNS = 12; // after this many replies SOMA suggests a human and lets the ordinary menu return

export interface Words { en: string; hi: string; hiF?: string }
const pick = (w: Words, lang: Lang, female: boolean) => (lang === "en" ? w.en : (female && w.hiF) || w.hi);

// First, as a person would: warmth and an invitation to talk. The numbers follow as a second passage, never as the opening.
const SELF_HARM_LINE: Words = {
  en: "I'm so sorry you're in this much pain. I'm right here with you, and I'm listening. Will you tell me what is happening?",
  hi: "मुझे बहुत दुख है कि आप इतनी तकलीफ़ में हैं। मैं यहीं आपके साथ हूँ, और मैं सुन रहा हूँ। क्या आप बताएँगे कि क्या हो रहा है?",
  hiF: "मुझे बहुत दुख है कि आप इतनी तकलीफ़ में हैं। मैं यहीं आपके साथ हूँ, और मैं सुन रही हूँ। क्या आप बताएँगे कि क्या हो रहा है?",
};
const SELF_HARM_AGAIN: Words[] = [
  { en: "Thank you for trusting me with that. I'm not going anywhere. What has been the hardest part?", hi: "यह मुझे बताने के लिए शुक्रिया। मैं कहीं नहीं जा रहा। सबसे मुश्किल क्या रहा है?", hiF: "यह मुझे बताने के लिए शुक्रिया। मैं कहीं नहीं जा रही। सबसे मुश्किल क्या रहा है?" },
  { en: "I hear how much pain you're carrying. You don't have to go through it alone. Is there someone who could be with you right now?", hi: "मैं समझ सकता हूँ कि आप कितना दर्द उठा रहे हैं। आपको यह अकेले नहीं सहना है। क्या कोई है जो अभी आपके साथ रह सके?", hiF: "मैं समझ सकती हूँ कि आप कितना दर्द उठा रहे हैं। आपको यह अकेले नहीं सहना है। क्या कोई है जो अभी आपके साथ रह सके?" },
  { en: "I'm staying right here with you. Can you tell me a little more about what happened today?", hi: "मैं यहीं आपके साथ हूँ। क्या आप थोड़ा और बताएँगे कि आज क्या हुआ?" },
];
/** The way to real help: said after the warm words, and again on every other turn while the danger is in the air. */
export const helpNumbers = (lang: Lang, again: boolean): string =>
  lang === "en"
    ? again
      ? "If you feel you might hurt yourself, please call 112 or Tele-MANAS on 14416 right now."
      : "You matter. If you might hurt yourself, please call 112, the emergency number, or Tele-MANAS on 14416, a free helpline open day and night. If someone you trust is near, tell them and ask them to stay with you. Are you safe right now?"
    : again
      ? "अगर आपको लगे कि आप खुद को नुकसान पहुँचा सकते हैं, तो कृपया अभी 112 या टेली-मानस 14416 पर कॉल कीजिए।"
      : "आप मायने रखते हैं। अगर आप खुद को नुकसान पहुँचा सकते हैं, तो कृपया 112 (इमरजेंसी नंबर) या टेली-मानस हेल्पलाइन 14416 (मुफ़्त, दिन-रात) पर कॉल कीजिए। अगर कोई भरोसेमंद व्यक्ति पास है, तो उसे बताइए और साथ रहने को कहिए। क्या आप अभी सुरक्षित हैं?";
const START: Words = {
  en: "I'm so sorry you're going through this. It's completely okay to feel this way, and you don't have to face it alone. I'm here with you. Would you like to tell me what is weighing on you most?",
  hi: "मुझे सच में दुख है कि आप इससे गुज़र रहे हैं। ऐसा महसूस करना बिल्कुल ठीक है, और आपको यह अकेले नहीं झेलना है। मैं आपके साथ हूँ। क्या आप बताना चाहेंगे कि सबसे ज़्यादा क्या परेशान कर रहा है?",
};
// Replies after the first, in turn. None says what a result means, that all will be well, or what to do about health.
const KEEP_GOING: Words[] = [
  { en: "Thank you for telling me. That sounds really heavy. I'm listening, so take your time.", hi: "मुझे बताने के लिए शुक्रिया। यह सच में बहुत भारी लगता है। मैं सुन रहा हूँ, आप आराम से बताइए।", hiF: "मुझे बताने के लिए शुक्रिया। यह सच में बहुत भारी लगता है। मैं सुन रही हूँ, आप आराम से बताइए।" },
  { en: "It makes sense that you feel this way. Not knowing what comes next can be so hard. What is the hardest part for you right now?", hi: "आपका ऐसा महसूस करना समझ में आता है। आगे क्या होगा, यह न जानना बहुत मुश्किल होता है। अभी आपके लिए सबसे मुश्किल क्या है?" },
  { en: "You are not alone in this. Many people feel frightened when they get news about their health. Is there someone you trust who could be with you today?", hi: "आप इसमें अकेले नहीं हैं। सेहत की खबर मिलने पर बहुत से लोग डर जाते हैं। क्या कोई भरोसेमंद व्यक्ति है जो आज आपके साथ रह सके?" },
  { en: "I'm still here. We can go slowly. Would it help to talk about what you are most afraid of, or just to sit with this for a moment?", hi: "मैं अभी भी यहाँ हूँ। हम धीरे-धीरे चल सकते हैं। क्या यह बताना अच्छा रहेगा कि आपको सबसे ज़्यादा किस बात का डर है, या कुछ देर बस शांत रहना?" },
  { en: "Whatever you are feeling is allowed. You don't have to be strong right now. I'm listening.", hi: "आप जो भी महसूस कर रहे हैं, वह ठीक है। अभी आपको मज़बूत बनने की ज़रूरत नहीं है। मैं सुन रहा हूँ।", hiF: "आप जो भी महसूस कर रहे हैं, वह ठीक है। अभी आपको मज़बूत बनने की ज़रूरत नहीं है। मैं सुन रही हूँ।" },
];
/** Every third reply, and when the talk has gone on: a person who can really help. `org` is the hospital's name. */
export const humanHelp = (org: string | null, lang: Lang): string =>
  lang === "en"
    ? `If you would like, ${org ?? "your hospital"} can arrange for a doctor or genetic counsellor to explain your report and talk it through with you. I can help you ask for a time.`
    : `अगर आप चाहें, तो ${org ?? "आपका अस्पताल"} किसी डॉक्टर या जेनेटिक काउंसलर से आपकी रिपोर्ट समझाने और बात करने का समय तय कर सकता है। मैं समय माँगने में आपकी मदद कर सकता हूँ।`;
const BETTER: Words = {
  en: "I'm glad you are feeling a little steadier. I'm here whenever you want to talk again. Shall we go back to your tests and reports?",
  hi: "मुझे खुशी है कि आप थोड़ा बेहतर महसूस कर रहे हैं। जब भी बात करना चाहें, मैं यहाँ हूँ। क्या हम आपके टेस्ट और रिपोर्ट पर वापस चलें?",
};

export const selfHarmLine = (turn: number, lang: Lang, female: boolean) => pick(turn <= 1 ? SELF_HARM_LINE : SELF_HARM_AGAIN[(turn - 2) % SELF_HARM_AGAIN.length]!, lang, female);
export const startLine = (lang: Lang, female: boolean) => pick(START, lang, female);
/** "I don't feel well": it may be the body or the heart, so SOMA asks, kindly, and says what to do if it is the body and feels serious. */
export const isUnwell = (text: string) =>
  /\b(don'?t|do not|not|am not|'?m not) (feel|feeling) (well|good|okay|ok|right)\b|\b(feel|feeling|am) (sick|unwell|weak|dizzy|terrible|awful)\b|\bnot (okay|ok|alright|well)\b|तबीयत|तबियत|ठीक नहीं (लग|हूँ|हूं)|tabiyat/i.test(text);
const UNWELL: Words = {
  en: "I'm sorry you're not feeling well. Is it something you feel in your body, or are you feeling low or upset? I'm listening. If it's your body and it feels serious, please call 112 or tell someone near you right away.",
  hi: "मुझे दुख है कि आपकी तबीयत ठीक नहीं है। क्या यह शरीर में महसूस हो रहा है, या मन उदास या परेशान है? मैं सुन रहा हूँ। अगर यह शरीर की तकलीफ़ है और गंभीर लग रही है, तो कृपया तुरंत 112 पर कॉल कीजिए या पास किसी को बताइए।",
  hiF: "मुझे दुख है कि आपकी तबीयत ठीक नहीं है। क्या यह शरीर में महसूस हो रहा है, या मन उदास या परेशान है? मैं सुन रही हूँ। अगर यह शरीर की तकलीफ़ है और गंभीर लग रही है, तो कृपया तुरंत 112 पर कॉल कीजिए या पास किसी को बताइए।",
};
export const unwellLine = (lang: Lang, female: boolean) => pick(UNWELL, lang, female);
export const keepGoingLine = (turn: number, lang: Lang, female: boolean) => pick(KEEP_GOING[(turn - 1) % KEEP_GOING.length]!, lang, female);
/**
 * What to say for what they are going through. All fixed, so the answer is instant and nothing unexpected can be said. No
 * promises, no results, no medical words. Hindi avoids "I am listening" forms that change with the speaker's gender.
 */
interface Theme { when: RegExp; en: string[]; hi: string[] }
const THEMES: Theme[] = [
  { // depression, emptiness, loneliness: checked before the others
    when: /depress|hopeless|empty|lonely|\balone\b|no hope|lost hope|losing hope|worthless|burden|no one (cares|understands)|nobody (cares|understands)|can'?t (get up|sleep|eat)|numb|अवसाद|डिप्रेशन|उम्मीद|अकेला|अकेली|खालीपन|बेकार|अकेले|udaas|udas|akela|akeli|nirash/i,
    en: [
      "I'm really glad you told me. Feeling this empty and tired is painful, and you deserve care. How long has it felt this way?",
      "You are not a burden, and you are not alone right now. I'm here with you. What would help you most at this moment?",
      "Feelings this heavy are hard to carry alone. Is there someone you trust you could talk to today?",
      "I'm taking what you say seriously, and I'm listening. Tell me whatever you'd like, at your own pace.",
    ],
    hi: [
      "आपने मुझे बताया, यह अच्छा किया। इतना खालीपन और थकान दर्द देती है, और आप देखभाल के हक़दार हैं। यह कब से ऐसा लग रहा है?",
      "आप किसी पर बोझ नहीं हैं, और अभी आप अकेले नहीं हैं। मैं यहीं हूँ। इस वक़्त आपको सबसे ज़्यादा क्या मदद करेगा?",
      "इतना भारी एहसास अकेले उठाना मुश्किल है। क्या कोई भरोसेमंद व्यक्ति है जिससे आप आज बात कर सकें?",
      "आप जो कह रहे हैं, मैं उसे गंभीरता से ले रहा हूँ। अपनी रफ़्तार से, जो चाहें बताइए।",
    ],
  },
  { // why me, shock
    when: /why (me|us|did this)|can'?t believe|shock|unfair|not fair|क्यों मेरे|मेरे साथ ही|सदमा|विश्वास नहीं|kyun mere|mere saath hi/i,
    en: [
      "I'm so sorry. It's natural to ask why, and it isn't fair to have to face this. I'm here to listen.",
      "That question hurts, and there isn't always an answer. You're not alone in this. What are you feeling most right now?",
      "It's a lot to take in. Take your time. I'm right here with you.",
    ],
    hi: [
      "मुझे बहुत दुख है। यह पूछना स्वाभाविक है कि मेरे साथ ही क्यों, और यह सब झेलना आसान नहीं है। मैं सुनने के लिए यहीं हूँ।",
      "यह सवाल दुखता है, और हर बार इसका जवाब नहीं होता। आप इसमें अकेले नहीं हैं। अभी आपको सबसे ज़्यादा क्या महसूस हो रहा है?",
      "यह सब एक साथ समझना बहुत भारी है। आप अपना वक़्त लीजिए। मैं यहीं हूँ।",
    ],
  },
  { // family
    when: /family|kids?|children|child|parents?|mother|father|wife|husband|son\b|daughter|परिवार|बच्च|माँ|पापा|पत्नी|पति|बेटा|बेटी|parivar|bachche|bacche/i,
    en: [
      "Thinking about the people you love makes this even heavier. They care about you too. What worries you most for them?",
      "It shows how much you love them. You don't have to carry this thought by yourself. Would you like to tell me more?",
      "Your family is on your mind, of course. Is there someone close you could lean on today?",
    ],
    hi: [
      "अपनों के बारे में सोचने से यह और भारी लगता है। वे भी आपकी परवाह करते हैं। उनके लिए सबसे ज़्यादा किस बात की चिंता है?",
      "इससे पता चलता है कि आप उन्हें कितना प्यार करते हैं। यह सोच आपको अकेले नहीं उठानी है। क्या आप थोड़ा और बताना चाहेंगे?",
      "परिवार का ख़याल आना स्वाभाविक है। क्या कोई अपना है जिसका सहारा आप आज ले सकें?",
    ],
  },
  { // angry
    when: /angry|anger|furious|frustrat|so mad|fed up|hate this|गुस्सा|ग़ुस्सा|नाराज़|नाराज|चिढ़|gussa|naraz/i,
    en: [
      "It's okay to feel angry. This is hard, and it can feel unfair. I'm listening. Tell me what has upset you.",
      "Your anger makes sense. You can let it out here, and I won't judge.",
      "Being this frustrated is exhausting. What is the part that bothers you most?",
    ],
    hi: [
      "गुस्सा आना ठीक है। यह मुश्किल है और नाइंसाफ़ी जैसा भी लग सकता है। मैं सुन रहा हूँ। बताइए, किस बात ने आपको परेशान किया?",
      "आपका गुस्सा समझ में आता है। यहाँ आप खुलकर कह सकते हैं, मैं कुछ नहीं कहूँगा।",
      "इतनी झुंझलाहट थका देती है। सबसे ज़्यादा किस बात से परेशानी है?",
    ],
  },
  { // overwhelmed, lost
    when: /overwhelm|too much|don'?t know what to do|do not know what to do|what (do|will|should) i do|lost|confus|can'?t cope|can'?t handle|can'?t take|क्या करूँ|क्या करूं|समझ नहीं आ|संभाल नहीं|संभल नहीं|बहुत ज़्यादा|kya karoon|samajh nahi/i,
    en: [
      "That's a lot to take in all at once. We don't have to solve everything now. What is the one thing worrying you most?",
      "It's okay not to know what to do yet. Let's slow down together. What feels hardest right now?",
      "Anyone would feel overwhelmed. One small step at a time. I'm here with you.",
    ],
    hi: [
      "यह सब एक साथ संभालना बहुत ज़्यादा है। हमें अभी सब कुछ सुलझाना नहीं है। सबसे ज़्यादा किस एक बात की चिंता है?",
      "अभी न पता होना ठीक है कि क्या करें। चलिए, थोड़ा धीमे चलते हैं। इस वक़्त सबसे मुश्किल क्या लग रहा है?",
      "कोई भी इस हाल में घबरा जाएगा। एक-एक छोटा क़दम। मैं आपके साथ हूँ।",
    ],
  },
  { // sad, crying
    when: /\bsad\b|crying|\bcry\b|tears|heartbroken|down\b|\blow\b|unhappy|miserable|दुखी|रो |रोना|रो रहा|रो रही|उदास|दुख|आँसू|आंसू|dukhi|rona|ro raha|ro rahi/i,
    en: [
      "I'm so sorry you're feeling this low. You don't have to hide it from me. What has been weighing on you?",
      "It's okay to cry, or just sit with it for a moment. I'm not going anywhere.",
      "Sadness like this deserves to be heard. Would you like to tell me more?",
      "Thank you for being honest about how you feel. That takes courage. I'm right here.",
    ],
    hi: [
      "मुझे बहुत दुख है कि आप इतना उदास महसूस कर रहे हैं। आपको मुझसे छुपाने की ज़रूरत नहीं है। आपके मन पर क्या भारी पड़ रहा है?",
      "रोना ठीक है, या बस कुछ देर चुप बैठना भी। मैं कहीं नहीं जा रहा।",
      "ऐसी उदासी को सुना जाना चाहिए। क्या आप थोड़ा और बताएँगे?",
      "अपने एहसास सच-सच बताने के लिए शुक्रिया। इसमें हिम्मत लगती है। मैं यहीं हूँ।",
    ],
  },
  { // afraid, anxious, worried
    when: /scared|afraid|frighten|terrif|anxi|nervous|worried|worry|panic|fear|dread|डर|घबरा|चिंता|फिक्र|बेचैन|dar lag|darr|ghabra|chinta|fikr|bechain/i,
    en: [
      "That sounds really frightening. Waiting and not knowing is one of the hardest things. I'm here with you. What is the scariest part right now?",
      "It makes sense to feel afraid. All your feelings are welcome here. What keeps coming back to your mind?",
      "You don't have to be brave for me. Tell me what you're afraid of, and we'll take it slowly.",
      "I hear you. Fear like this is heavy to carry. Take a slow breath with me. I'm listening.",
    ],
    hi: [
      "यह सचमुच डरा देने वाला है। इंतज़ार करना और कुछ न जानना सबसे मुश्किल चीज़ों में से है। मैं आपके साथ हूँ। अभी सबसे ज़्यादा डर किस बात का है?",
      "डरना स्वाभाविक है। आपके सारे एहसास यहाँ ठीक हैं। बार-बार आपके मन में क्या आ रहा है?",
      "मेरे सामने आपको बहादुर बनने की ज़रूरत नहीं है। बताइए किस बात का डर है, हम धीरे-धीरे बात करेंगे।",
      "मैं आपकी बात समझ रहा हूँ। ऐसा डर उठाना भारी होता है। मेरे साथ एक गहरी साँस लीजिए। मैं सुन रहा हूँ।",
    ],
  },
];
/** The fixed reply for what they said, or null if it fits none of these (then the general lines are used). */
export function comfortLine(text: string, turn: number, lang: Lang): string | null {
  const theme = THEMES.find((t) => t.when.test(text));
  if (!theme) return null;
  const lines = lang === "en" ? theme.en : theme.hi;
  return lines[(turn - 1) % lines.length]!;
}
export const betterLine = (lang: Lang, female: boolean) => pick(BETTER, lang, female);

/**
 * A model's reply is used only if it is short, kind and says nothing about the patient's results or health. Anything else, and
 * the fixed lines are used instead. No digits (no figures, no phone numbers), no promises, no medical words.
 */
const FORBIDDEN = /\d|will be (fine|ok|okay|alright|all right)|(everything|it|all)('s| is| will be) (fine|ok|okay|alright|all right|going to be)|nothing to worry|don'?t worry|no need to worry|not serious|nothing serious|you('re| are) (fine|healthy|safe from)|\b(diagnos\w*|medic\w*|medicine|tablet|dose|drug|treat\w*|cure\w*|risk|mutation|variant|cancer|positive|negative|normal|abnormal|pathogenic|prognosis|survive|surviv\w*|chances?|percent|probab\w*|http|www|@)\b|चिंता मत|सब ठीक हो जाएगा|सब ठीक है|कुछ नहीं हुआ|कुछ गंभीर नहीं|दवा|इलाज|कैंसर|जोखिम|खतरा|म्यूटेशन/i;
export function safeComfort(reply: string, lang: Lang): string | null {
  const text = reply.replace(/[*_#>`]/g, "").replace(/\s+/g, " ").trim();
  const sentences = text.split(/(?<=[.!?।])\s+/).filter(Boolean);
  if (!text || text.length > 480 || sentences.length > 4 || FORBIDDEN.test(text)) return null;
  // Devanagari for Hindi, Latin for English: a model that answers in the wrong language is not used
  const hindi = /[\u0900-\u097F]/.test(text);
  if (lang === "hi" ? !hindi : hindi) return null;
  return text;
}
