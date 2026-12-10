import { parseBuilderDax } from "@/builder/parse";
import { normalizeDax } from "@/builder/tokenizer";
import { fixtures } from "@/model/fixture";
import { FixtureModelClient } from "@/model/fixture/client";
import { controlsFromSearch, defaultControls, type FixtureControls } from "@/model/fixture/controls";
import { LocalQueryStore } from "@/queries/local-store";
import { browserStorage } from "./browser-storage";
import type { Services } from "./services";
import type { AppStore } from "./store";

declare global {
    interface Window {
        /** Fixture mode's simulation switches, exposed so a person or a browser test can flip them at run time. */
        __exploreFixture?: FixtureControls;
        /** The fixture models' data, so a browser test can change a model and then refresh its metadata. */
        __exploreFixtures?: typeof fixtures;
        /** The app store, exposed in fixture mode only, so browser tests can set up state directly. */
        __exploreStore?: AppStore;
    }
}

/** Services for fixture mode: made-up models, and saved queries kept in this browser's localStorage. */
export function createFixtureServices(): Services {
    const controls = { ...defaultControls(), ...controlsFromSearch(window.location.search) };
    window.__exploreFixture = controls;
    window.__exploreFixtures = fixtures;
    return {
        models: new FixtureModelClient({ controls, parseBuilder: parseBuilderDax, normalize: normalizeDax }),
        store: new LocalQueryStore(browserStorage()),
        contextNote: "Fixture mode: made-up models and data",
        onStoreCreated: (store) => {
            window.__exploreStore = store;
        },
    };
}
