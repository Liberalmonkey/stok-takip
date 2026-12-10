import { defineConfig } from "vitest/config";

// Integration tests against the linked cloud Supabase project. Needs .env.local
// (Supabase URL/keys + E2E_TEST_* user). Each run creates and deletes a throwaway org.
export default defineConfig({
  test: { include: ["tests/db/**/*.test.ts"], testTimeout: 60_000, hookTimeout: 60_000, fileParallelism: false },
});
