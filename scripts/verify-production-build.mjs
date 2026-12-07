// Static checks on dist/ (run after `npm run build`): the production bundle must be same-origin, free of development
// endpoints/credentials/source maps, and served from the /app/ base. Exit code 1 on any failure.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join } from "node:path";
const DIST = process.argv[2] ?? "dist"; const bad = []; const note = [];
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk(DIST);
const html = readFileSync(join(DIST, "index.html"), "utf8");
if (!/(src|href)="\/app\/assets\//.test(html)) bad.push("index.html does not reference assets under /app/assets/");
if (/(src|href)="(?!\/app\/|data:)[^"]*"/.test(html.replace(/<meta[^>]*>/g, ""))) bad.push("index.html references a non-/app/ resource");
// The recommended proxy CSP is script-src 'self'; style-src 'self' (docs/PATIENT_PORTAL_PROXY_SECURITY.md): the HTML must hold no inline script, inline style or event handler.
if (/<script(?![^>]*\ssrc=)[^>]*>/i.test(html)) bad.push("index.html contains an inline <script> (blocked by the recommended CSP)");
if (/<style[\s>]/i.test(html)) bad.push("index.html contains an inline <style> (blocked by the recommended CSP)");
if (/\sstyle="/i.test(html) || /\son[a-z]+="/i.test(html)) bad.push("index.html contains an inline style attribute or event handler (blocked by the recommended CSP)");
for (const f of files) {
  if (f.endsWith(".map")) bad.push(`source map shipped: ${f}`);
  if (!/\.(js|css|html)$/.test(f)) continue;
  const t = readFileSync(f, "utf8");
  const checks = [
    [/localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]/, "localhost / loopback address"],
    [/GEPER_API_URL|CLINICAL_[A-Z_]+/, "backend environment variable name"],
    [/Geper-Dev|geper\.test|@patient\.|dev[-_]?password/i, "development credential or fixture string"],
    [/sourceMappingURL/, "sourceMappingURL"],
    [/AKIA[0-9A-Z]{12}|BEGIN (RSA |EC )?PRIVATE KEY|s3:\/\/|amazonaws\.com/, "secret / storage path"],
    [/console\.(log|debug|info|table|dir)\(/, "console logging call"],
  ];
  for (const [re, what] of checks) { const m = t.match(re); if (m) bad.push(`${f}: ${what} -> "${m[0]}"`); }
  const abs = [...t.matchAll(/https?:\/\/[a-z0-9.-]+/gi)].map((m) => m[0]).filter((u) => !/w3\.org|react\.dev|reactjs\.org|reactrouter\.com|github\.com\/remix/i.test(u));
  if (abs.length) bad.push(`${f}: absolute external URL(s): ${[...new Set(abs)].join(", ")}`);
  if (f.endsWith(".js")) note.push(`${f}: ${(t.length / 1024).toFixed(1)} kB raw, ${(gzipSync(t).length / 1024).toFixed(1)} kB gzip`);
}
note.forEach((n) => console.log("INFO", n));
if (bad.length) { bad.forEach((b) => console.log("FAIL", b)); process.exit(1); }
console.log(`OK: ${files.length} files in ${DIST}/ — same-origin only, no dev endpoints/credentials/source maps/console logging.`);
