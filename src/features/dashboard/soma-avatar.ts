// The animated face. Loaded only when a patient opens SOMA, because it is large.
import { LipsyncEn } from "lipsync-en";
import { TalkingHead } from "talkinghead";
import type { Character, Recording } from "../../services/soma-voice";
import { romanise } from "../../utils/romanise";

export function createAvatar(node: HTMLElement) {
  const head = new TalkingHead(node, { lipsyncModules: [], lipsyncLang: "en", cameraView: "head", dracoEnabled: false, ttsEndpoint: "", modelFPS: 30 });
  head.lipsync.en = new LipsyncEn(); // given here: the library would otherwise look for the file at run time

  return {
    async show(character: Character) {
      head.stopSpeaking();
      await head.showAvatar({
        url: `${import.meta.env.BASE_URL}soma/${character}/avatar.gltf`, body: character === "ira" ? "F" : "M",
        avatarMood: "neutral", lipsyncLang: "en", baseline: { headRotateX: -0.01, eyeBlinkLeft: 0.05, eyeBlinkRight: 0.05 },
      });
      head.setView("head", { cameraDistance: 0, cameraY: 0 });
    },
    async say(recording: Recording) {
      const bytes = Uint8Array.from(atob(recording.audio), (c) => c.charCodeAt(0));
      const audio = await head.audioCtx.decodeAudioData(bytes.buffer);
      await head.audioCtx.resume();
      head.stopSpeaking(); // a newer answer replaces the older one
      head.speakAudio({ audio, words: recording.words.map(romanise), wtimes: recording.wtimes, wdurations: recording.wdurations }, { lipsyncLang: "en" });
      return audio.duration;
    },
    quiet: () => head.stopSpeaking(),
    /** Looks up, tilts the head and glances from side to side until the returned function is called. */
    think() {
      let side = 1;
      const pose = () => {
        side = -side;
        head.setFixedValue("eyesRotateX", -0.55, 500);
        head.setFixedValue("eyesRotateY", 0.5 * side, 700);
        head.setFixedValue("headRotateZ", 0.14 * side, 900);
        head.setFixedValue("browInnerUp", 0.7, 500);
        head.setFixedValue("mouthPucker", 0.3, 500);
        head.setFixedValue("mouthRight", side > 0 ? 0.35 : 0, 500);
      };
      pose();
      const moving = setInterval(pose, 1400);
      return () => {
        clearInterval(moving);
        for (const part of ["eyesRotateX", "eyesRotateY", "headRotateZ", "browInnerUp", "mouthPucker", "mouthRight"]) head.setFixedValue(part, null);
      };
    },
    close: () => head.dispose(),
  };
}

export type Avatar = ReturnType<typeof createAvatar>;
