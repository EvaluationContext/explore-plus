import { describe, expect, it } from "vitest";
import { controlsFromSearch } from "./controls";

describe("fixture controls", () => {
    it("reads every switch from the URL", () => {
        const search = "?fixture.latency=50&fixture.fail=network&fixture.failNext=dax&fixture.hang=1&fixture.definitions=hidden&fixture.metadata=unavailable&fixture.probe=error&fixture.models=none";
        expect(controlsFromSearch(search)).toEqual({
            latencyMs: 50,
            failAlways: "network",
            failNext: "dax",
            hang: true,
            definitionsUnreadable: true,
            metadataUnavailable: true,
            probeError: true,
            noModels: true,
        });
        expect(controlsFromSearch("?fixture.latency=0")).toEqual({ latencyMs: 0 });
    });

    it("returns only the switches that are present with a value it knows", () => {
        expect(controlsFromSearch("")).toEqual({});
        expect(controlsFromSearch("?model=retailSales")).toEqual({});
        const search = "?fixture.latency=fast&fixture.fail=timeout&fixture.failNext=cancelled&fixture.hang=yes&fixture.definitions=shown&fixture.metadata=ok&fixture.probe=1&fixture.models=all";
        expect(controlsFromSearch(search)).toEqual({});
        expect(controlsFromSearch("?fixture.latency=-5")).toEqual({});
    });
});
