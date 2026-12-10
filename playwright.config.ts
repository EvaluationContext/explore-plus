import { defineConfig } from "@playwright/test";

const PORT = 5199;

// End-to-end tests run the app in fixture mode, so they need no tenant.
// They use the installed Edge rather than a downloaded browser.
export default defineConfig({
    testDir: "e2e",
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    reporter: [["list"]],
    use: {
        baseURL: `http://localhost:${PORT}`,
        channel: "msedge",
        viewport: { width: 1600, height: 1000 },
        trace: "retain-on-failure",
    },
    webServer: {
        command: `npx vite --port ${PORT} --strictPort`,
        url: `http://localhost:${PORT}`,
        reuseExistingServer: !process.env.CI,
        env: { VITE_EXPLORE_MODE: "fixture" },
        timeout: 60_000,
    },
});
