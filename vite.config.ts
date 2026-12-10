import react from "@vitejs/plugin-react-swc";
import { defineConfig } from "vite";
import { resolve } from "path";

const projectRoot = process.env.PROJECT_ROOT || import.meta.dirname;

// Monaco is loaded lazily, so on a cold cache the dev server would only discover these modules
// when the editor first opens, then re-optimise and reload the page. Listing them pre-bundles them at start-up.
// Keep in step with the imports in src/editor/monaco-setup.ts.
const monacoFeatures = [
    "bracketMatching", "caretOperations", "clipboard", "codicon", "comment", "contextmenu", "cursorUndo", "dnd", "find", "folding",
    "gotoLine", "hover", "indentation", "lineSelection", "linesOperations", "multicursor", "placeholderText", "quickCommand",
    "readOnlyMessage", "smartSelect", "snippet", "suggest", "toggleTabFocusMode", "wordHighlighter", "wordOperations", "wordPartOperations",
];
const monacoModules = [
    "monaco-editor/editor",
    ...monacoFeatures.map((feature) => `monaco-editor/features/${feature}/register`),
    "monaco-editor/editor/contrib/suggest/browser/suggestController",
    "monaco-editor/languages/definitions/msdax/msdax",
];

// `vite build --mode demo` builds the copy of the app that the documentation site embeds. It is fixture
// mode only: no env file is read, so nothing from a deployment can get into it, its paths are relative,
// so it works from whatever folder the site serves it in, Format is off, so it calls no outside service,
// and the exports that connect a workbook to a model are off, as its models are made up.
const demoEnv = { VITE_EXPLORE_MODE: "fixture", VITE_RAYFIN_FORMAT: "off", VITE_EXPLORE_CONNECTED_EXPORTS: "off" };
const demoDefine = Object.fromEntries(Object.entries(demoEnv).map(([name, value]) => [`import.meta.env.${name}`, JSON.stringify(value)]));

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
    plugins: [react()],
    resolve: {
        alias: { "@": resolve(projectRoot, "src") },
    },
    ...(mode === "demo" ? { base: "./", envDir: false as const, define: demoDefine } : {}),
    optimizeDeps: {
        include: monacoModules,
    },
    build: {
        // The editor's icon font goes into its stylesheet instead of a file of its own. In the deployed app,
        // where every asset needs the viewer's session, the fold arrows and find buttons showed as empty squares:
        // the font had not loaded.
        assetsInlineLimit: (file: string) => (/codicon[^/\\]*\.ttf$/.test(file) ? true : undefined),
    },
}));
