// The two third-party modules SOMA's face uses (vendor/README.md). Only what is used here is described.
declare module "talkinghead" {
  export class TalkingHead {
    constructor(node: HTMLElement, options: Record<string, unknown>);
    lipsync: Record<string, unknown>;
    audioCtx: AudioContext;
    showAvatar(avatar: Record<string, unknown>): Promise<void>;
    setView(view: string, options?: Record<string, unknown>): void;
    speakAudio(speech: { audio: AudioBuffer; words: string[]; wtimes: number[]; wdurations: number[] }, options: Record<string, unknown>): void;
    stopSpeaking(): void;
    setFixedValue(part: string, value: number | null, ms?: number): void;
    dispose(): void;
  }
}
declare module "lipsync-en" {
  export class LipsyncEn {}
}
