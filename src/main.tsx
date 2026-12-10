import { createRoot } from "react-dom/client";
import { ErrorBoundary } from "react-error-boundary";
import { ErrorFallback } from "./ErrorFallback";
import { resolveMode } from "./mode";
import "./styles/tokens.css";
import "./styles/app.css";

// Each value is read by name: handing over `import.meta.env` whole makes Vite write every VITE_* value into the bundle.
const mode = resolveMode({
    VITE_EXPLORE_MODE: import.meta.env.VITE_EXPLORE_MODE,
    VITE_RAYFIN_API_URL: import.meta.env.VITE_RAYFIN_API_URL,
    DEV: import.meta.env.DEV,
});
console.info(`[Explore+] starting in ${mode} mode`);
document.documentElement.dataset.exploreMode = mode;

const root = createRoot(document.getElementById("root")!);

// Each mode's root is loaded on its own: the Rayfin client throws at import time without its
// env vars, and the deployed app has no use for the fixture data.
if (mode === "fixture") {
    void Promise.all([import("./App"), import("./app/fixture-services")]).then(([{ default: App }, { createFixtureServices }]) => {
        const services = createFixtureServices();
        root.render(
            <ErrorBoundary FallbackComponent={ErrorFallback}>
                <App services={services} />
            </ErrorBoundary>,
        );
    });
} else {
    void import("./rayfin-root").then(({ RayfinRoot }) => root.render(<RayfinRoot />));
}
