/// <reference types="vitest" />
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// The session cookie is Secure + SameSite=Strict and the API refuses state-changing requests from another origin, so the
// UI must be served from the SAME ORIGIN as the API. The dev server proxies and deliberately keeps Host unchanged.
// The SPA lives under /app because the API owns /portal/*. Only /portal is forwarded: this application calls nothing else.
const target = process.env.GEPER_API_URL ?? "http://localhost:8000";
const proxy = { "/portal": { target, changeOrigin: false } };

// A second line of defence in the built page itself; the reverse proxy must send the real header (docs/PATIENT_PORTAL_SECURITY.md).
// Build only: the dev server needs inline scripts for hot reload.
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'";
const csp: Plugin = {
  name: "csp-meta",
  apply: "build",
  transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: CSP }, injectTo: "head-prepend" }],
};

export default defineConfig({
  base: "/app/",
  plugins: [react(), csp],
  server: { port: Number(process.env.GEPER_UI_PORT ?? 5173), strictPort: true, proxy },
  preview: { port: Number(process.env.GEPER_UI_PORT ?? 4173), strictPort: true, proxy },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./tests/unit/setup.ts"],
    include: ["tests/unit/**/*.test.{ts,tsx}"],
  },
});
