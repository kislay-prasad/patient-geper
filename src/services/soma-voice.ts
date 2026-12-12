// SOMA's recorded sentences: files of this site, made once (scripts/record-soma-voice.py). Nothing the patient types is
// sent anywhere. A sentence with no recording is simply shown without sound.
export type Character = "ved" | "ira";
export interface Recording { audio: string; words: string[]; wtimes: number[]; wdurations: number[] }

const folder = `${import.meta.env.BASE_URL}soma/voice/`;
const read = async <T>(name: string): Promise<T> => {
  const answer = await fetch(folder + name, { credentials: "omit" });
  if (!answer.ok) throw new Error("no recording");
  return answer.json() as Promise<T>;
};

let index: Promise<Record<Character, Record<string, string>>> | null = null;

export async function recordingOf(character: Character, sentence: string): Promise<Recording | null> {
  try {
    index ??= read("index.json");
    const file = (await index)[character]?.[sentence];
    return file ? await read<Recording>(file) : null;
  } catch {
    index = null;
    return null;
  }
}
