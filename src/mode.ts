/**
 * Which backend the app talks to.
 * - `fixture`: no tenant. Models, metadata, results and saved queries come from local fixtures and localStorage.
 * - `rayfin`: the deployed app. Queries go through the Rayfin connector as the signed-in viewer.
 */
export type AppMode = "fixture" | "rayfin";

interface ModeEnv {
    readonly VITE_EXPLORE_MODE?: string;
    readonly VITE_RAYFIN_API_URL?: string;
    /** True under the Vite dev server. */
    readonly DEV?: boolean;
}

/**
 * An explicit `VITE_EXPLORE_MODE` wins. Otherwise the dev server is always fixture mode: a deployment
 * leaves Rayfin env vars in `.env.local`, and `npm run dev` should not start talking to the tenant
 * because of that. A production build is rayfin mode when those env vars are present.
 */
export function resolveMode(env: ModeEnv): AppMode {
    if (env.VITE_EXPLORE_MODE === "fixture" || env.VITE_EXPLORE_MODE === "rayfin") return env.VITE_EXPLORE_MODE;
    if (env.DEV) return "fixture";
    return env.VITE_RAYFIN_API_URL ? "rayfin" : "fixture";
}
