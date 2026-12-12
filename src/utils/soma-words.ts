// Everything SOMA says in its own words, in English and Hindi. No AI model writes any of it.
// The word explanations are general and say nothing about the patient's own result. Neither language has been approved by a
// clinician yet.
//
// Questions deliberately contain no example answers ("say tomorrow", "say yes"): the microphone may hear SOMA itself.

export type Lang = "en" | "hi";
type Name = "Ved" | "Ira";
/** `hiF`: Hindi as a woman says it, where that differs. */
interface Line { en: string; hi: string; hiF?: string }

const LINES = {
  chatGreeting: { en: "Welcome! Hi, how can I assist you?", hi: "नमस्ते! मैं आपकी क्या मदद करूँ?" },
  report: { en: "Let me check on your report.", hi: "मैं आपकी रिपोर्ट देखता हूँ।", hiF: "मैं आपकी रिपोर्ट देखती हूँ।" },
  // the patient report a doctor approved: SOMA asks first, because others may hear, and never adds to it
  askSummary: {
    en: "I can go through the summary your doctor approved. Other people near you may hear it. Shall I?",
    hi: "आपके डॉक्टर की मंज़ूर की हुई जानकारी अंग्रेज़ी में है। आस-पास के लोग भी सुन सकते हैं। क्या मैं बताऊँ?",
  },
  hereSummary: { en: "Here is the summary your doctor approved.", hi: "यह रही आपके डॉक्टर की मंज़ूर की हुई जानकारी।" },
  noSummary: {
    en: "Your doctor has not approved a summary of your report yet. Please ask your hospital.",
    hi: "आपके डॉक्टर ने अभी आपकी रिपोर्ट की जानकारी मंज़ूर नहीं की है। कृपया अपने अस्पताल से पूछिए।",
  },
  summaryFailed: { en: "I could not get your summary just now. Please try again.", hi: "अभी जानकारी नहीं मिल पाई। कृपया दोबारा कोशिश कीजिए।" },
  askDetails: { en: "Do you want the full details?", hi: "क्या आप पूरी जानकारी सुनना चाहेंगे?" },
  summaryDeclined: { en: "Okay. You can still download your report below.", hi: "ठीक है। आप नीचे से अपनी रिपोर्ट डाउनलोड कर सकते हैं।" },
  summaryEnd: {
    en: "If you have questions about this, please ask your doctor. I can book an appointment if you like.",
    hi: "इस बारे में कोई सवाल हो तो अपने डॉक्टर से पूछिए। आप चाहें तो मैं अपॉइंटमेंट बुक कर सकता हूँ।",
    hiF: "इस बारे में कोई सवाल हो तो अपने डॉक्टर से पूछिए। आप चाहें तो मैं अपॉइंटमेंट बुक कर सकती हूँ।",
  },
  advice: {
    en: "I cannot advise you on that. Please speak with your doctor or a clinical expert. I can book an appointment if you like.",
    hi: "इस बारे में मैं सलाह नहीं दे सकता। अपने डॉक्टर या किसी विशेषज्ञ से बात कीजिए। आप चाहें तो मैं अपॉइंटमेंट बुक कर सकता हूँ।",
    hiF: "इस बारे में मैं सलाह नहीं दे सकती। अपने डॉक्टर या किसी विशेषज्ञ से बात कीजिए। आप चाहें तो मैं अपॉइंटमेंट बुक कर सकती हूँ।",
  },
  emergency: {
    en: "Please call 112, the emergency number, now, or go to the nearest emergency department. You do not have to face this alone.",
    hi: "कृपया अभी 112 (इमरजेंसी नंबर) पर कॉल कीजिए, या सबसे पास के अस्पताल जाइए। आप अकेले नहीं हैं।",
  },
  // added to "I didn't understand" when it was said aloud: a frightened or garbled sentence may be a real emergency
  emergencyIfSo: { en: "If this is an emergency, please call 112, the emergency number, now.", hi: "अगर यह इमरजेंसी है, तो कृपया अभी 112 (इमरजेंसी नंबर) पर कॉल कीजिए।" },
  thanks: { en: "You're welcome. Can I help with anything else?", hi: "आपका स्वागत है। और कोई मदद चाहिए?" },
  other: {
    en: "Sorry, I didn't understand that. I can help with your reports, appointments and genetics questions. Could you say it another way?",
    hi: "माफ़ कीजिए, मैं समझ नहीं पाया। मैं रिपोर्ट, अपॉइंटमेंट और जेनेटिक सवालों में मदद कर सकता हूँ। क्या आप दूसरी तरह से कहेंगे?",
    hiF: "माफ़ कीजिए, मैं समझ नहीं पाई। मैं रिपोर्ट, अपॉइंटमेंट और जेनेटिक सवालों में मदद कर सकती हूँ। क्या आप दूसरी तरह से कहेंगे?",
  },
  tests: { en: "Here are the tests your hospital offers.", hi: "आपके अस्पताल में ये टेस्ट होते हैं।" },
  noTests: { en: "Your hospital has not listed its tests here. Please contact your hospital.", hi: "आपके अस्पताल के टेस्ट यहाँ नहीं लिखे हैं। कृपया अस्पताल से संपर्क कीजिए।" },
  goingTo: { en: "Sure, here is that page. I'll stay in the corner if you need me.", hi: "ठीक है, यह रहा वह पेज। ज़रूरत हो तो मैं कोने में हूँ।" },
  notReady: { en: "That report is not available yet.", hi: "वह रिपोर्ट अभी उपलब्ध नहीं है।" },
  mayBeWrong: { en: "I might be wrong, so please check with your doctor.", hi: "मुझसे गलती हो सकती है, इसलिए अपने डॉक्टर से ज़रूर पूछिए।" },
  menu: { en: "Here is the menu.", hi: "यह रहा मेनू।" },
  noBooking: { en: "I cannot book online for your hospital. Please contact your hospital.", hi: "आपके अस्पताल के लिए ऑनलाइन बुकिंग नहीं हो सकती। कृपया अस्पताल से संपर्क कीजिए।" },
  askDoctor: { en: "Sure, let's book your appointment. Which doctor would you like to see? Tell me the name or the number.", hi: "ज़रूर, अपॉइंटमेंट बुक करते हैं। आप किस डॉक्टर से मिलना चाहेंगे? नाम या नंबर बताइए।" },
  askDoctorAgain: { en: "Sorry, I did not catch the doctor. Please tell me the number next to the name.", hi: "माफ़ कीजिए, डॉक्टर समझ नहीं आए। नाम के आगे लिखा नंबर बताइए।" },
  stillDoctor: { en: "We can still book your appointment: which doctor would you like? Or say cancel.", hi: "अपॉइंटमेंट अभी भी बुक हो सकता है: कौन से डॉक्टर चाहिए? या \"कैंसल\" कहिए।" },
  awake: { en: "Hi, how are you doing?", hi: "नमस्ते, आप कैसे हैं?" },
  canHelp: { en: "I can help you move around the pages, book an appointment, or go through your report summary. What would you like?", hi: "मैं आपको पेज दिखा सकता हूँ, अपॉइंटमेंट बुक कर सकता हूँ, या आपकी रिपोर्ट का सारांश बता सकता हूँ। क्या करूँ?", hiF: "मैं आपको पेज दिखा सकती हूँ, अपॉइंटमेंट बुक कर सकती हूँ, या आपकी रिपोर्ट का सारांश बता सकती हूँ। क्या करूँ?" },
  sorry: { en: "I'm sorry for the frustration. How can I help you?", hi: "आपको परेशानी हुई, माफ़ कीजिए। मैं आपकी क्या मदद करूँ?" },
  imWell: { en: "I'm doing well, thank you for asking. What can I do for you?", hi: "मैं बढ़िया हूँ, पूछने के लिए धन्यवाद। मैं आपके लिए क्या करूँ?" },
  glad: { en: "Glad to hear that. What can I do for you?", hi: "यह सुनकर अच्छा लगा। मैं आपके लिए क्या करूँ?" },
  sorryToHear: { en: "I'm sorry to hear that. I'm here to help. What can I do for you?", hi: "यह सुनकर दुख हुआ। मैं मदद के लिए यहाँ हूँ। मैं आपके लिए क्या करूँ?" },
  askDate: { en: "Which date would you like to come?", hi: "आप किस तारीख को आना चाहेंगे?" },
  askDateAgain: { en: "Sorry, I did not get the date. Which day and month?", hi: "माफ़ कीजिए, तारीख समझ नहीं आई। कौन सा दिन और महीना?" },
  badDate: { en: "I can only book within the next two months. Which date would you like?", hi: "मैं सिर्फ़ अगले दो महीनों में बुक कर सकता हूँ। कौन सी तारीख चाहिए?", hiF: "मैं सिर्फ़ अगले दो महीनों में बुक कर सकती हूँ। कौन सी तारीख चाहिए?" },
  askTime: { en: "What time suits you?", hi: "आपके लिए कौन सा समय सही रहेगा?" },
  askTimeAgain: { en: "Sorry, I did not get the time. What time would you like?", hi: "माफ़ कीजिए, समय समझ नहीं आया। कितने बजे?" },
  speakEnglish: { en: "Okay, we can continue the conversation in English.", hi: "Okay, we can continue the conversation in English." },
  speakHindi: { en: "ठीक है, अब हम हिंदी में बात करेंगे।", hi: "ठीक है, अब हम हिंदी में बात करेंगे।" },
  whoIsFree: { en: "Here is who is available that day. Which time suits you?", hi: "उस दिन ये डॉक्टर खाली हैं। आपके लिए कौन सा समय सही रहेगा?" },
  notThatDay: { en: "Sorry, the doctor is not available on the day you asked for, but is available on these days. Which one would you like, or tell me another date.", hi: "माफ़ कीजिए, डॉक्टर आपके बताए दिन उपलब्ध नहीं हैं, लेकिन इन दिनों उपलब्ध हैं। आप कौन सा लेंगे, या कोई और तारीख बताइए।" },
  notFree: { en: "That time is not free. Here are the closest free times. Which one would you like?", hi: "वह समय खाली नहीं है। ये सबसे पास के खाली समय हैं। आप कौन सा लेंगे?" },
  noTimes: { en: "There are no free times from that date. Which other date would you like?", hi: "उस तारीख से कोई समय खाली नहीं है। कोई दूसरी तारीख बताइए।" },
  askPhone: { en: "What phone number should the hospital call you on?", hi: "अस्पताल आपको किस फ़ोन नंबर पर कॉल करे?" },
  askOldPhone: { en: "Should I use your old number, or do you want to give a new one?", hi: "आपका पुराना नंबर इस्तेमाल करूँ, या आप नया नंबर देंगे?" },
  askPhoneAgain: { en: "Sorry, I did not get the number. Please say it digit by digit.", hi: "माफ़ कीजिए, नंबर समझ नहीं आया। एक-एक अंक करके बताइए।" },
  confirm: { en: "Please check the details on the screen. Shall I book this appointment?", hi: "स्क्रीन पर जानकारी देख लीजिए। क्या मैं यह अपॉइंटमेंट बुक कर दूँ?" },
  askPhoneMore: { en: "I only got part of your number. Please say the rest of it.", hi: "आपका पूरा नंबर नहीं मिला। बाकी अंक बताइए।" },
  changePhone: { en: "Sorry about that. Please tell me your phone number again.", hi: "माफ़ कीजिए। अपना फ़ोन नंबर दोबारा बताइए।" },
  askChange: { en: "No problem. What should I change?", hi: "कोई बात नहीं। क्या बदलना है?" },
  recallDraft: { en: "Here is what you have told me so far.", hi: "आपने अब तक यह बताया है।" },
  recallBooked: { en: "Here is the appointment you booked.", hi: "आपका बुक किया हुआ अपॉइंटमेंट यह है।" },
  recallNone: { en: "You have not booked an appointment in this conversation yet.", hi: "इस बातचीत में आपने अभी कोई अपॉइंटमेंट बुक नहीं किया है।" },
  cancelled: { en: "Okay, I have not booked anything. Can I help with anything else?", hi: "ठीक है, कुछ बुक नहीं किया गया। और कोई मदद चाहिए?" },
  booked: { en: "Your appointment is booked. Please write down the reference code on the screen.", hi: "आपका अपॉइंटमेंट बुक हो गया है। स्क्रीन पर लिखा रेफ़रेंस कोड लिख लीजिए।" },
  bye: { en: "Okay, goodbye. I'm here whenever you need me.", hi: "ठीक है, फिर मिलेंगे। जब ज़रूरत हो, मैं यहाँ हूँ।" },
  whoAmI: {
    en: "I'm SOMA, your genetics assistant. I can book appointments, open your reports and explain genetic words.",
    hi: "मैं सोमा हूँ, आपका जेनेटिक्स सहायक। मैं अपॉइंटमेंट बुक कर सकता हूँ, रिपोर्ट खोल सकता हूँ और जेनेटिक शब्द समझा सकता हूँ।",
    hiF: "मैं सोमा हूँ, आपकी जेनेटिक्स सहायक। मैं अपॉइंटमेंट बुक कर सकती हूँ, रिपोर्ट खोल सकती हूँ और जेनेटिक शब्द समझा सकती हूँ।",
  },
  changeBooking: {
    en: "I cannot change or cancel an appointment from here. Please call your hospital and give them your reference code.",
    hi: "यहाँ से अपॉइंटमेंट बदला या रद्द नहीं हो सकता। कृपया अस्पताल को कॉल करके अपना रेफ़रेंस कोड बताइए।",
  },
  hours: {
    en: "I do not know the opening hours. Please ask your hospital. I can book an appointment if you like.",
    hi: "मुझे खुलने का समय नहीं पता। कृपया अस्पताल से पूछिए। आप चाहें तो मैं अपॉइंटमेंट बुक कर सकता हूँ।",
    hiF: "मुझे खुलने का समय नहीं पता। कृपया अस्पताल से पूछिए। आप चाहें तो मैं अपॉइंटमेंट बुक कर सकती हूँ।",
  },
  human: { en: "To speak with a person, please contact your hospital. Their details are on the Support page.", hi: "किसी व्यक्ति से बात करने के लिए अस्पताल से संपर्क कीजिए। उनकी जानकारी सपोर्ट पेज पर है।" },
  helpBooking: { en: "Just answer my question, or say cancel to stop booking.", hi: "बस मेरे सवाल का जवाब दीजिए, या बुकिंग रोकने के लिए \"कैंसल\" कहिए।" },
  checkFailed: { en: "I could not check that just now. Please say it again.", hi: "अभी जाँच नहीं हो पाई। कृपया दोबारा बोलिए।" },
  freeThen: { en: "Here are the free times then. Which one would you like?", hi: "उस वक़्त ये समय खाली हैं। आप कौन सा लेंगे?" },
  tooManyBookings: { en: "This phone number already has three upcoming appointments, which is the most allowed. Tell me a different number, or call your hospital.", hi: "इस फ़ोन नंबर पर पहले से तीन अपॉइंटमेंट हैं, इससे ज़्यादा नहीं हो सकते। कोई दूसरा नंबर बताइए, या अस्पताल को कॉल कीजिए।" },
  bookingFailed: { en: "I could not book that just now. Nothing has been confirmed. Please try another time.", hi: "अभी बुक नहीं हो पाया। कुछ भी पक्का नहीं हुआ है। कृपया कोई दूसरा समय बताइए।" },
} satisfies Record<string, Line>;

export type LineKey = keyof typeof LINES;

const WARNING: Line = {
  en: "I might be wrong, so please check with your doctor or a clinical expert.",
  hi: "मुझसे गलती हो सकती है, इसलिए अपने डॉक्टर या विशेषज्ञ से ज़रूर पूछिए।",
};

// the more specific wording comes first
const WORDS: Array<[RegExp, string, string]> = [
  [/likely pathogenic|लाइकली पैथोजेनिक/, "Likely pathogenic means a DNA change that very probably causes disease, though the evidence is not complete.", "लाइकली पैथोजेनिक का मतलब है डीएनए का ऐसा बदलाव जिससे बीमारी होने की बहुत संभावना है, पर सबूत पूरे नहीं हैं।"],
  [/likely benign|लाइकली बिनाइन/, "Likely benign means a DNA change that very probably does not cause disease.", "लाइकली बिनाइन का मतलब है डीएनए का ऐसा बदलाव जिससे बीमारी होने की संभावना बहुत कम है।"],
  [/pathogenic|पैथोजेनिक/, "Pathogenic means a DNA change that has been shown to cause a disease.", "पैथोजेनिक का मतलब है डीएनए का ऐसा बदलाव जिससे बीमारी होना साबित हुआ है।"],
  [/benign|बिनाइन/, "Benign means a DNA change that is not expected to cause disease.", "बिनाइन का मतलब है डीएनए का ऐसा बदलाव जिससे बीमारी होने की उम्मीद नहीं होती।"],
  [/uncertain significance|\bvus\b|वीयूएस/, "A variant of uncertain significance is a DNA change where there is not enough evidence yet to say whether it causes disease.", "वीयूएस ऐसा डीएनए बदलाव है जिसके बारे में अभी इतने सबूत नहीं हैं कि कहा जा सके कि वह बीमारी करता है या नहीं।"],
  [/heterozygous|हेटेरो/, "Heterozygous means a change was found in one of your two copies of a gene.", "हेटेरोज़ायगस का मतलब है कि बदलाव आपके जीन की दो में से एक कॉपी में मिला।"],
  [/homozygous|होमोज/, "Homozygous means a change was found in both of your copies of a gene.", "होमोज़ायगस का मतलब है कि बदलाव आपके जीन की दोनों कॉपी में मिला।"],
  [/\bcarrier\b|कैरियर/, "A carrier has one changed copy of a gene, usually without being ill, and can pass it on to children.", "कैरियर के पास जीन की एक बदली हुई कॉपी होती है। आम तौर पर वह बीमार नहीं होता, पर यह बच्चों में जा सकती है।"],
  [/negative result|नेगेटिव/, "A negative result generally means the test did not find the change it was looking for.", "नेगेटिव रिज़ल्ट का मतलब आम तौर पर यह है कि जिस बदलाव को जाँचा गया, वह नहीं मिला।"],
  [/positive result|पॉज़िटिव|पॉजिटिव/, "A positive result generally means the test found the change it was looking for.", "पॉज़िटिव रिज़ल्ट का मतलब आम तौर पर यह है कि जिस बदलाव को जाँचा गया, वह मिला।"],
  [/sequencing|सीक्वेंसिंग/, "DNA sequencing is reading the order of the letters in your DNA.", "डीएनए सीक्वेंसिंग का मतलब है आपके डीएनए के अक्षरों का क्रम पढ़ना।"],
  [/\bpcr\b|पीसीआर/, "PCR is a laboratory method that makes many copies of a piece of DNA, so that it can be tested.", "पीसीआर लैब का एक तरीका है जिससे डीएनए के एक टुकड़े की बहुत सारी कॉपी बनाकर जाँच की जाती है।"],
  [/\bmutations?\b|म्यूटेशन/, "A mutation is a change in DNA. Many are harmless, but some can cause disease.", "म्यूटेशन डीएनए में हुआ बदलाव है। कई बदलावों से नुकसान नहीं होता, पर कुछ बीमारी का कारण बन सकते हैं।"],
  [/\bvariants?\b|वेरिएंट|वैरिएंट/, "A variant is a difference in DNA compared with the usual reference. Most variants are harmless.", "वेरिएंट आपके डीएनए में सामान्य क्रम से अलग कोई अंतर है। ज़्यादातर वेरिएंट से नुकसान नहीं होता।"],
  [/\bchromosomes?\b|क्रोमोसोम|गुणसूत्र/, "A chromosome is a tightly packed length of DNA. Most human cells have 46 of them.", "क्रोमोसोम कसकर लिपटा हुआ डीएनए है। इंसान की ज़्यादातर कोशिकाओं में 46 क्रोमोसोम होते हैं।"],
  [/\bgenome\b|जीनोम/, "Your genome is your complete set of DNA.", "जीनोम आपका पूरा डीएनए होता है।"],
  [/\bgenes?\b|जीन/, "A gene is a section of DNA that holds the instructions for making something your body needs.", "जीन डीएनए का एक हिस्सा है जिसमें शरीर के लिए ज़रूरी कोई चीज़ बनाने का निर्देश होता है।"],
  [/\bdna\b|डीएनए|डी एन ए/, "DNA is the molecule that carries your genetic instructions.", "डीएनए वह अणु है जिसमें आपके आनुवंशिक निर्देश होते हैं।"],
  [/\brna\b|आरएनए/, "RNA is a molecule that helps put the instructions in DNA to work.", "आरएनए वह अणु है जो डीएनए के निर्देशों पर काम करवाने में मदद करता है।"],
  [/\bproteins?\b|प्रोटीन/, "Proteins are molecules that do most of the work inside your cells.", "प्रोटीन वे अणु हैं जो कोशिकाओं के अंदर ज़्यादातर काम करते हैं।"],
];

export function line(key: LineKey, lang: Lang, female = false): string {
  const l: Line = LINES[key];
  return lang === "en" ? l.en : (female && l.hiF) || l.hi;
}

export const greeting = (name: Name, lang: Lang = "en") =>
  lang === "en"
    ? `Welcome! Hi, I'm ${name}, your personal assistant. I'm here to help you.`
    : name === "Ved" ? "नमस्ते, मैं वेद हूँ, आपका निजी सहायक। मैं आपकी मदद के लिए हूँ।" : "नमस्ते, मैं इरा हूँ, आपकी निजी सहायक। मैं आपकी मदद के लिए हूँ।";

/** The few words said when the virtual assistant arrives. The full list is `skills`, given only when the patient asks what it can do. */
export function shortIntro(name: Name, lang: Lang = "en"): string {
  if (lang === "en") return `Hi, I'm ${name}. I can open pages, read your reports, and book appointments. What would you like?`;
  return name === "Ved"
    ? "नमस्ते, मैं वेद हूँ। मैं पेज खोल सकता हूँ, रिपोर्ट सुना सकता हूँ और अपॉइंटमेंट बुक कर सकता हूँ। बताइए, क्या करूँ?"
    : "नमस्ते, मैं इरा हूँ। मैं पेज खोल सकती हूँ, रिपोर्ट सुना सकती हूँ और अपॉइंटमेंट बुक कर सकती हूँ। बताइए, क्या करूँ?";
}

/** What SOMA can do, said when the virtual assistant arrives and whenever the patient asks. */
export function skills(lang: Lang = "en", female = false): string[] {
  if (lang === "en") return [
    "Here is what I can do for you.",
    "I can take you to any page, like your tests, reports, profile or settings.",
    "I can tell you how many tests you have, and where each one has reached.",
    "I can open your reports, and read you the summary your doctor approved.",
    "I can explain your tests in simple words.",
    "And I can book an appointment for you.",
    "Just speak to me, in English or Hindi.",
  ];
  const can = female ? "सकती" : "सकता";
  return [
    `मैं आपके लिए ये सब कर ${can} हूँ।`,
    `मैं आपको किसी भी पेज पर ले जा ${can} हूँ, जैसे टेस्ट, रिपोर्ट, प्रोफ़ाइल या सेटिंग।`,
    `मैं बता ${can} हूँ कि आपके कितने टेस्ट हैं, और हर टेस्ट कहाँ तक पहुँचा है।`,
    `मैं आपकी रिपोर्ट खोल ${can} हूँ, और डॉक्टर की मंज़ूर की हुई समरी पढ़कर सुना ${can} हूँ।`,
    `मैं आपके टेस्ट आसान शब्दों में समझा ${can} हूँ।`,
    `और मैं आपके लिए अपॉइंटमेंट बुक कर ${can} हूँ।`,
    "बस मुझसे हिंदी या अंग्रेज़ी में बात कीजिए।",
  ];
}

export const ASKS_SKILLS = /what (all )?(can|do) you (do|help)|how can you help|your (skills|features)|what are you able|आप क्या(-क्या| क्या)? कर|तुम क्या(-क्या| क्या)? कर|क्या(-| )क्या कर सक|\b(aap|tum) kya (kya )?kar/i;

/** Every sentence SOMA can say, so that each can be recorded once. English first. */
export const spokenBy = (name: Name): string[] =>
  (["en", "hi"] as const).flatMap((lang) => [
    greeting(name, lang),
    ...skills(lang, name === "Ira"),
    ...(Object.keys(LINES) as LineKey[]).map((key) => line(key, lang, name === "Ira")),
    ...WORDS.map(([, en, hi]) => (lang === "en" ? `${en} ${WARNING.en}` : `${hi} ${WARNING.hi}`)),
  ]);

/** The explanation of the genetics word being asked about ("What is a VUS?", "जीन क्या है?"), with the warning. */
export function explain(question: string, lang: Lang = "en"): string | null {
  const q = question.toLowerCase();
  const asking = /\b(what|what's|whats|mean|means|meaning|explain|define|understand)\b|क्या|मतलब|समझा|बता/.test(q) || q.trim().split(/\s+/).length <= 2;
  const found = asking && WORDS.find(([pattern]) => pattern.test(q));
  return found ? `${found[lang === "en" ? 1 : 2]} ${WARNING[lang]}` : null;
}
