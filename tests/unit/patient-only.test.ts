// Regression guard: this application is for patients only.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "../..");
const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]));
const sources = walk(join(root, "src")).map((f) => ({ file: relative(root, f).replace(/\\/g, "/"), text: readFileSync(f, "utf8") }));
const offenders = (pattern: RegExp) => sources.filter((s) => pattern.test(s.text)).map((s) => s.file);

describe("patient-only application", () => {
  it("has no staff, hospital-workflow or administration files", () => {
    expect(sources.map((s) => s.file).filter((f) => /\/(hospital|staff|admin|doctor|lab)[^/]*\//i.test(f))).toEqual([]);
  });

  it("calls only patient endpoints", () => {
    const paths = sources.flatMap((s) => [...s.text.matchAll(/\bapi(?:<[^(]*>)?\(\s*[`"]([^`"?]+)/g)].map((m) => m[1]));
    expect(paths.length).toBeGreaterThan(8);
    expect(paths.filter((p) => !p.startsWith("/portal/"))).toEqual([]);
  });

  it("reaches the network only through the API client and the anonymous directory and booking clients", () => {
    expect(offenders(/\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon/)).toEqual(["src/services/api-client.ts", "src/services/booking.ts", "src/services/directory.ts", "src/services/soma-voice.ts"]);
    // SOMA's voice reads only this site's own recordings, without the session cookie
    const voice = sources.find((s) => s.file === "src/services/soma-voice.ts")!.text;
    expect(voice).toContain('credentials: "omit"');
    expect(voice).toContain("soma/voice/");
    for (const area of ["directory", "booking"]) {
      const client = sources.find((s) => s.file === `src/services/${area}.ts`)!.text;
      expect(client).toContain('credentials: "omit"');
      expect([...client.matchAll(/[`"](\/[a-z][^`"?$]*)/g)].map((m) => m[1]).filter((p) => !p.startsWith(`/${area}/`))).toEqual([]);
    }
  });

  it("has no staff route, link or control", () => {
    expect(offenders(/["'`]\/(hospital|staff|admin|activate)\b|["'`]\/app\/login|staff (log|sign)[ -]?in/i)).toEqual([]);
  });

  it("stores nothing in the browser, logs nothing and loads nothing from third parties", () => {
    expect(offenders(/sessionStorage|indexedDB|document\.cookie|serviceWorker/)).toEqual([]);
    // the one exception: the "Hey Soma" choices, and the phone number last booked with (removed at sign-out)
    expect(offenders(/localStorage/)).toEqual(["src/utils/soma-settings.ts"]);
    expect(offenders(/console\.|dangerouslySetInnerHTML/)).toEqual([]);
    // the one exception: a link to Google Maps that the patient may tap, with only the hospital's name and address in it
    expect(offenders(/https?:\/\//)).toEqual(["src/utils/soma-contact.ts"]);
    expect(offenders(/style=\{/)).toEqual([]); // the content security policy forbids inline styles
  });
});
