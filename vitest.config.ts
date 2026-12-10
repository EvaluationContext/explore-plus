import { configDefaults, defineConfig } from "vitest/config";
import { resolve } from "path";

export default defineConfig({
    test: {
        exclude: [...configDefaults.exclude, "**/dist/**", "e2e/**"],
        environment: "jsdom",
        globals: true,
    },
    resolve: {
        alias: { "@": resolve(import.meta.dirname, "src") },
    },
});
