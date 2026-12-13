/**
 * Everything that pulls in Monaco. This module is only ever loaded through `loadMonaco()`, so Monaco stays out
 * of the initial bundle. Monaco comes from the installed package (no CDN): the app has to work inside Fabric
 * with no outside script loads.
 */
import * as monaco from "monaco-editor/editor";
// Only the editor features the app uses, rather than `monaco-editor` itself, which also brings every language and four language services.
import "monaco-editor/features/bracketMatching/register";
import "monaco-editor/features/caretOperations/register";
import "monaco-editor/features/clipboard/register";
import "monaco-editor/features/codicon/register";
import "monaco-editor/features/comment/register";
import "monaco-editor/features/contextmenu/register";
import "monaco-editor/features/cursorUndo/register";
import "monaco-editor/features/dnd/register";
import "monaco-editor/features/find/register";
import "monaco-editor/features/folding/register";
import "monaco-editor/features/gotoLine/register";
import "monaco-editor/features/hover/register";
import "monaco-editor/features/indentation/register";
import "monaco-editor/features/lineSelection/register";
import "monaco-editor/features/linesOperations/register";
import "monaco-editor/features/multicursor/register";
import "monaco-editor/features/placeholderText/register";
import "monaco-editor/features/quickCommand/register";
import "monaco-editor/features/readOnlyMessage/register";
import "monaco-editor/features/smartSelect/register";
import "monaco-editor/features/snippet/register";
import "monaco-editor/features/suggest/register";
// In 0.58 the suggest feature's register entry leaves out the controller that shows the list, so it is named here.
import "monaco-editor/editor/contrib/suggest/browser/suggestController";
import "monaco-editor/features/toggleTabFocusMode/register";
import "monaco-editor/features/wordHighlighter/register";
import "monaco-editor/features/wordOperations/register";
import "monaco-editor/features/wordPartOperations/register";
import EditorWorker from "monaco-editor/editor/editor.worker?worker";
import { conf, language } from "monaco-editor/languages/definitions/msdax/msdax";
import type { ModelMetadata } from "@/model/types";
import { describeMeasure, measureAt, suggest, type SuggestionKind } from "./completion";
import { DAX_FUNCTIONS } from "./dax-functions";

export const DAX_LANGUAGE = "msdax";
export const EDITOR_THEME = "explore-light";

// Vite bundles the worker from the package. DAX has no language service, so the editor worker is the only one.
self.MonacoEnvironment = { getWorker: () => new EditorWorker() };

/**
 * Monaco's own DAX definition with three changes: functions get their own token so they can be coloured
 * apart from keywords, names in quotes and brackets are coloured as the mockup has them, and `--` starts a comment.
 */
function daxLanguage(): monaco.languages.IMonarchLanguage {
    const builtIn = language.functions as string[];
    const known = new Set(builtIn.map((name) => name.toUpperCase()));
    const isWordRule = (rule: monaco.languages.IMonarchLanguageRule) => Array.isArray(rule) && typeof rule[1] === "object" && "cases" in rule[1];
    return {
        ...language,
        functions: [...builtIn, ...DAX_FUNCTIONS.map((fn) => fn.name).filter((name) => !known.has(name))],
        tokenizer: {
            ...language.tokenizer,
            // Dots are part of function names such as STDEV.P, which Monaco's rule would split in two.
            root: language.tokenizer.root.map((rule): monaco.languages.IMonarchLanguageRule => (isWordRule(rule)
                ? [/[a-z_][\w.]*/, { cases: { "@keywords": "keyword", "@functions": "predefined", "@default": "identifier" } }]
                : rule)),
            comments: [[/--.*/, "comment"], ...language.tokenizer.comments],
            complexIdentifiers: [
                [/\[/, { token: "ref", next: "@bracketedIdentifier" }],
                [/'/, { token: "string.table", next: "@quotedIdentifier" }],
            ],
            bracketedIdentifier: [
                [/[^\]]+/, "ref"],
                [/]]/, "ref"],
                [/]/, { token: "ref", next: "@pop" }],
            ],
            quotedIdentifier: [
                [/[^']+/, "string.table"],
                [/''/, "string.table"],
                [/'/, { token: "string.table", next: "@pop" }],
            ],
        },
    };
}

/** Colours from the design mockup. Monaco themes take literal colours, so the tokens are repeated here. */
function defineTheme() {
    monaco.editor.defineTheme(EDITOR_THEME, {
        base: "vs",
        inherit: true,
        rules: [
            { token: "keyword", foreground: "0000ff" },
            { token: "predefined", foreground: "3165bb" },
            { token: "string", foreground: "a31515" },
            { token: "number", foreground: "098658" },
            { token: "comment", foreground: "008000" },
            { token: "ref", foreground: "001080" },
            { token: "identifier", foreground: "242424" },
        ],
        colors: {
            "editor.background": "#ffffff",
            "editor.foreground": "#242424",
            "editorLineNumber.foreground": "#8a8a8a",
            "editorLineNumber.activeForeground": "#242424",
            "editor.lineHighlightBackground": "#00000000",
            "editor.lineHighlightBorder": "#e0e0e0",
            "editorIndentGuide.background1": "#e0e0e0",
            "editorIndentGuide.activeBackground1": "#c7c7c7",
            "editorGutter.foldingControlForeground": "#616161",
            "editor.findMatchBackground": "#f2a65e",
            "editor.findMatchHighlightBackground": "#f8dfb5",
            "editorWidget.background": "#ffffff",
            "editorWidget.border": "#c7c7c7",
            "editorSuggestWidget.background": "#ffffff",
            "editorSuggestWidget.border": "#c7c7c7",
            "editorSuggestWidget.selectedBackground": "#e6f2ef",
            "editorSuggestWidget.selectedForeground": "#242424",
            "editorSuggestWidget.highlightForeground": "#117865",
            "editorSuggestWidget.focusHighlightForeground": "#117865",
            "editorHoverWidget.background": "#ffffff",
            "editorHoverWidget.border": "#c7c7c7",
            "quickInputList.focusBackground": "#e6f2ef",
            "quickInputList.focusForeground": "#242424",
            "list.highlightForeground": "#117865",
            "list.focusHighlightForeground": "#117865",
            "input.border": "#c7c7c7",
            "inputOption.activeBorder": "#117865",
            "inputOption.activeBackground": "#e6f2ef",
            "inputOption.activeForeground": "#117865",
            // The right-click menu, drawn as the app's own menus are, so it stands out from the white editor
            "menu.background": "#ffffff",
            "menu.foreground": "#242424",
            "menu.border": "#c7c7c7",
            "menu.selectionBackground": "#e6f2ef",
            "menu.selectionForeground": "#242424",
            "menu.separatorBackground": "#e0e0e0",
            "widget.shadow": "#00000024",
            focusBorder: "#117865",
        },
    });
}

const COMPLETION_KINDS: Record<SuggestionKind, monaco.languages.CompletionItemKind> = {
    table: monaco.languages.CompletionItemKind.Struct,
    column: monaco.languages.CompletionItemKind.Field,
    measure: monaco.languages.CompletionItemKind.Function,
    function: monaco.languages.CompletionItemKind.Method,
    keyword: monaco.languages.CompletionItemKind.Keyword,
};

// The providers are registered once for the language, so they read the selected model's metadata from wherever the DAX editor points them.
let metadataSource: () => ModelMetadata | null = () => null;
// A second editor, such as the measure dialog's, names the source for its own text. It then has metadata while
// the DAX editor is not mounted, and neither editor's mounting or unmounting changes what the other reads.
const textSources = new WeakMap<monaco.editor.ITextModel, () => ModelMetadata | null>();

/** Tells completion and hover where to find the metadata of the model being queried. */
export function setMetadataSource(source: () => ModelMetadata | null) {
    metadataSource = source;
}

/** The same for one text only, which goes on reading this source whatever `setMetadataSource` is given. */
export function setTextMetadataSource(text: monaco.editor.ITextModel, source: () => ModelMetadata | null) {
    textSources.set(text, source);
}

function metadataFor(text: monaco.editor.ITextModel): ModelMetadata | null {
    return (textSources.get(text) ?? metadataSource)();
}

function registerProviders() {
    monaco.languages.registerCompletionItemProvider(DAX_LANGUAGE, {
        triggerCharacters: ["[", "'"],
        provideCompletionItems(model, position) {
            const offset = model.getOffsetAt(position);
            const text = model.getValue();
            const result = suggest(text.slice(0, offset), text.slice(offset), metadataFor(model));
            const range = monaco.Range.fromPositions(model.getPositionAt(result.from), model.getPositionAt(offset + result.consumeAfter));
            return {
                suggestions: result.items.map((item) => ({
                    label: item.description ? { label: item.label, description: item.description } : item.label,
                    kind: COMPLETION_KINDS[item.kind],
                    detail: item.detail,
                    documentation: item.documentation ? { value: item.documentation } : undefined,
                    insertText: item.insertText,
                    insertTextRules: item.snippet ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet : undefined,
                    filterText: item.filterText,
                    sortText: item.sortText,
                    range,
                })),
            };
        },
    });

    monaco.languages.registerHoverProvider(DAX_LANGUAGE, {
        provideHover(model, position) {
            const found = measureAt(model.getValue(), model.getOffsetAt(position), metadataFor(model));
            if (!found) return null;
            return {
                range: monaco.Range.fromPositions(model.getPositionAt(found.start), model.getPositionAt(found.end)),
                contents: describeMeasure(found.measure).map((value) => ({ value })),
            };
        },
    });
}

monaco.languages.register({ id: DAX_LANGUAGE, extensions: [".dax", ".msdax"], aliases: ["DAX", "MSDAX"] });
monaco.languages.setMonarchTokensProvider(DAX_LANGUAGE, daxLanguage());
// `--` is as valid as `//`, but Monaco toggles one line comment marker; `//` is the one DAX query view uses.
monaco.languages.setLanguageConfiguration(DAX_LANGUAGE, conf);
defineTheme();
registerProviders();

// Aliases beside Monaco's own keys, which all keep working. The Ctrl+Up/Down alias replaces scroll by line.
monaco.editor.addKeybindingRules([
    { keybinding: monaco.KeyMod.CtrlCmd | monaco.KeyCode.UpArrow, command: "editor.action.moveLinesUpAction", when: "editorTextFocus && !editorReadonly" },
    { keybinding: monaco.KeyMod.CtrlCmd | monaco.KeyCode.DownArrow, command: "editor.action.moveLinesDownAction", when: "editorTextFocus && !editorReadonly" },
    { keybinding: monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.UpArrow, command: "editor.action.insertCursorAbove", when: "editorTextFocus" },
    { keybinding: monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.DownArrow, command: "editor.action.insertCursorBelow", when: "editorTextFocus" },
]);

export { monaco };
