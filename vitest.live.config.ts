import { defineConfig } from "vitest/config";
import { resolve } from "path";

// Tests that query a real semantic model through the Rayfin CLI. Run with `npm run test:live`.
// Kept out of `npm test` because they need a sign-in and a tenant.
export default defineConfig({
    test: {
        include: ["live/**/*.live.ts"],
        environment: "node",
        testTimeout: 120_000,
        hookTimeout: 600_000,
        fileParallelism: false,
    },
    resolve: {
        alias: { "@": resolve(import.meta.dirname, "src") },
    },
});
