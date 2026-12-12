"""Records every sentence SOMA can say, as Ved and as Ira, into public/soma/voice/.

Run it from the repository folder with the voice server running (the BIJ Live server, which uses Voicebox):

    python scripts/record-soma-voice.py

Run it again after changing the wording in src/utils/soma-words.ts or src/utils/soma-summary-words.ts. Sentences already recorded are skipped.
The recordings are real people's cloned voices, so they are not committed to git (.gitignore).
"""
import hashlib
import json
import subprocess
import urllib.request
from pathlib import Path

SERVER = "http://127.0.0.1:8765"
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "soma" / "voice"
open_ = urllib.request.build_opener(urllib.request.ProxyHandler({})).open

listing = subprocess.run(
    ["node", "--input-type=module", "-e",
     "const w = await import('./src/utils/soma-words.ts');"
     # the sealed report summary's fixed sentences (English only)
     "const s = await import('./src/utils/soma-summary-words.ts');"
     "process.stdout.write(JSON.stringify({ved: [...w.spokenBy('Ved'), ...s.SUMMARY_SPOKEN], ira: [...w.spokenBy('Ira'), ...s.SUMMARY_SPOKEN]}))"],
    cwd=ROOT, capture_output=True, check=True, encoding="utf-8").stdout
sentences = json.loads(listing)

def language(text):
    return "hi" if any("ऄ" <= c <= "ह" for c in text) else "en"


def file_of(character, text):
    return f"{character}-{hashlib.sha256(text.encode()).hexdigest()[:16]}.json"


def write_index():
    """Lists what has been recorded, so a run that is still going can already be heard."""
    index = {c: {t: file_of(c, t) for t in lines if (OUT / file_of(c, t)).is_file()} for c, lines in sentences.items()}
    (OUT / "index.json").write_text(json.dumps(index), encoding="utf-8")


OUT.mkdir(parents=True, exist_ok=True)
# English first (it is quick), and one voice and language at a time so the voice model is not swapped for every line
jobs = [(c, lang, t) for lang in ("en", "hi") for c, lines in sentences.items() for t in lines if language(t) == lang]
missing = 0
write_index()
for n, (character, lang, text) in enumerate(jobs, 1):
    name = file_of(character, text)
    note = "ready"
    if not (OUT / name).is_file():
        body = json.dumps({"text": text, "lang": lang, "turbo": character == "ved", "partner": character == "ira",
                           "keep": True}).encode()
        request = urllib.request.Request(f"{SERVER}/api/voice/speak", body,
                                         {"Content-Type": "application/json", "Origin": SERVER})
        try:
            with open_(request, timeout=600) as answer:
                speech = json.load(answer)
            if speech["words"]:
                kept = {key: speech[key] for key in ("audio", "words", "wtimes", "wdurations")}
                (OUT / name).write_text(json.dumps(kept), encoding="utf-8")
                write_index()
            else:
                missing, note = missing + 1, "no word times, not saved"
        except OSError as error:
            missing, note = missing + 1, f"FAILED: {error}"
    print(f"{n}/{len(jobs)} {lang} {character} {note}", flush=True)

write_index()
print(f"Done. {len(jobs) - missing} recorded, {missing} missing.")
