import { defineConfig } from "vitest/config";
// REAL-backend integration tests. Run with the dev backend up: `npm run test:integration`.
export default defineConfig({ test: { environment: "node", include: ["tests/integration/**/*.test.ts"], setupFiles: ["tests/integration/setup.ts"], testTimeout: 150_000, hookTimeout: 150_000, fileParallelism: false } });
