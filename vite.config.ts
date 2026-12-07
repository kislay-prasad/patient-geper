/// <reference types="vitest" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The GEPER session cookies are Secure + SameSite=Strict and the API refuses
// state-changing requests whose Origin host differs from Host. The UI must
// therefore be served from the SAME ORIGIN as the API. In development the
// Vite server proxies the API paths and deliberately does NOT rewrite Host
// (no changeOrigin), so Origin and Host agree. In production put both behind
// one reverse proxy that preserves Host (or list the UI origin in
// CLINICAL_ALLOWED_ORIGINS on the API).
//
// The SPA lives under /app because the API owns /portal/* (and the patient
// cookie is scoped to Path=/portal).
const target = process.env.GEPER_API_URL ?? "http://localhost:8000";
// Every router prefix the backend mounts (verified against GET /openapi.json). A prefix missing here is
// answered 404 by Vite, not by the API.
const apiPaths = ["/auth", "/clinic", "/admin", "/portal", "/lab", "/review", "/exceptions"];

export default defineConfig({
  base: "/app/",
  plugins: [react()],
  server: {
    port: 5173,
    proxy: Object.fromEntries(apiPaths.map((p) => [p, { target, changeOrigin: false }])),
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test-setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
