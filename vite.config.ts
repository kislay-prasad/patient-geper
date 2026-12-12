/// <reference types="vitest" />
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// The session cookie is Secure + SameSite=Strict and the API refuses state-changing requests from another origin, so the
// UI must be served from the SAME ORIGIN as the API. The dev server proxies and deliberately keeps Host unchanged.
// The SPA lives under /app because the API owns /portal/*. Besides it, only /directory, /booking and (locally) SOMA are forwarded: the public
// hospital directory and appointment booking are separate services. This application calls nothing else.
const target = process.env.GEPER_API_URL ?? "http://localhost:8000";
const proxy = {
  // SOMA is a separate local service under /portal/ so that the session cookie reaches it. It must be listed first.
  // Without GEPER_SOMA_URL there is no such service, and the API answers 404.
  ...(process.env.GEPER_SOMA_URL ? { "/portal/soma": { target: process.env.GEPER_SOMA_URL, changeOrigin: false } } : {}),
  "/portal": { target, changeOrigin: false },
  "/directory": { target: process.env.GEPER_DIRECTORY_URL ?? "http://localhost:8865", changeOrigin: false },
  "/booking": { target: process.env.GEPER_BOOKING_URL ?? "http://localhost:8965", changeOrigin: false },
};

// A second line of defence in the built page itself; the reverse proxy must send the real header (docs/PATIENT_PORTAL_SECURITY.md).
// Build only: the dev server needs inline scripts for hot reload.
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'";
const csp: Plugin = {
  name: "csp-meta",
  apply: "build",
  transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: CSP }, injectTo: "head-prepend" }],
};

// SOMA's face: third-party code kept in vendor/ (see vendor/README.md).
const vendor = (path: string) => fileURLToPath(new URL(`./vendor/${path}`, import.meta.url));
const alias = [
  { find: /^three$/, replacement: vendor("three/build/three.module.js") },
  { find: /^three\/addons\/libs\/meshopt_decoder\.module\.js$/, replacement: vendor("meshopt-unused.js") },
  { find: /^three\/addons\//, replacement: vendor("three/addons/") },
  { find: /^talkinghead$/, replacement: vendor("talkinghead/talkinghead.mjs") },
  { find: /^lipsync-en$/, replacement: vendor("talkinghead/lipsync-en.mjs") },
];

export default defineConfig({
  base: "/app/",
  plugins: [react(), csp],
  resolve: { alias },
  server: { port: Number(process.env.GEPER_UI_PORT ?? 5173), strictPort: true, proxy },
  preview: { port: Number(process.env.GEPER_UI_PORT ?? 4173), strictPort: true, proxy },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./tests/unit/setup.ts"],
    include: ["tests/unit/**/*.test.{ts,tsx}"],
  },
});
