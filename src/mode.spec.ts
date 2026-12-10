import { describe, expect, it } from "vitest";
import { resolveMode } from "./mode";

describe("resolveMode", () => {
    it("is fixture mode on a fresh clone, and under the dev server even after a deployment has written Rayfin env vars", () => {
        expect(resolveMode({})).toBe("fixture");
        expect(resolveMode({ DEV: true })).toBe("fixture");
        expect(resolveMode({ DEV: true, VITE_RAYFIN_API_URL: "https://example.test" })).toBe("fixture");
    });

    it("uses rayfin mode in a production build that has Rayfin env vars", () => {
        expect(resolveMode({ DEV: false, VITE_RAYFIN_API_URL: "https://example.test" })).toBe("rayfin");
        expect(resolveMode({ DEV: false })).toBe("fixture");
    });

    it("lets a VITE_EXPLORE_MODE it knows override everything else", () => {
        expect(resolveMode({ VITE_EXPLORE_MODE: "nonsense", DEV: true })).toBe("fixture");
        expect(resolveMode({ VITE_EXPLORE_MODE: "fixture", VITE_RAYFIN_API_URL: "https://example.test" })).toBe("fixture");
        expect(resolveMode({ VITE_EXPLORE_MODE: "rayfin", DEV: true })).toBe("rayfin");
    });
});
