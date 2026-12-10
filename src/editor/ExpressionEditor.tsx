import { useEffect, useRef, useState } from "react";
import { selectMetadata, useAppStore } from "@/app/store";
import type { monaco } from "./monaco-setup";
import "./expression-editor.css";

interface ExpressionEditorProps {
    readonly value: string;
    readonly onChange: (value: string) => void;
    readonly ariaLabel: string;
    /** Puts the cursor in the editor once it has loaded. */
    readonly autoFocus?: boolean;
}

type LoadState = "loading" | "ready" | "failed";

/** Fluent's focus manager (Tabster) would otherwise take the Tab key, which accepts a suggestion while the list is open. */
const TAB_IS_THE_EDITORS = { "data-tabster": JSON.stringify({ uncontrolled: { completely: true } }) };

const OPTIONS: monaco.editor.IStandaloneEditorConstructionOptions = {
    automaticLayout: true,
    // The DAX editor's font (mount-editor.ts), at its size without zoom.
    fontFamily: 'Consolas, "Cascadia Mono", "Courier New", monospace',
    fontSize: 12,
    lineHeight: 19 / 12,
    lineNumbers: "off",
    lineDecorationsWidth: 8,
    glyphMargin: false,
    folding: false,
    minimap: { enabled: false },
    stickyScroll: { enabled: false },
    // Bracket colours are a model setting, which Monaco only reads under this dotted name; its typed option has no effect.
    ...({ "bracketPairColorization.enabled": false } as object),
    renderLineHighlight: "none",
    scrollBeyondLastLine: false,
    overviewRulerLanes: 0,
    overviewRulerBorder: false,
    padding: { top: 6, bottom: 6 },
    tabSize: 4,
    insertSpaces: true,
    detectIndentation: false,
    wordWrap: "on",
    quickSuggestions: { other: true, comments: false, strings: false },
    // The suggestion list is taller than the editor, so it is placed against the window.
    fixedOverflowWidgets: true,
    // This is one field of a form: Tab moves on to the next one, and still accepts a suggestion while the list is open.
    tabFocusMode: true,
    // Hovers show text from the model, as in the DAX editor: no remote images, no link detection.
    markdownImages: { allowedOrigins: [] },
    links: false,
};

/**
 * A few lines of DAX with the DAX editor's colouring, completion and hovers, for the expression of a query measure.
 * Monaco is loaded on demand, so this component can be imported anywhere without bringing the editor into the first download.
 */
export function ExpressionEditor({ value, onChange, ariaLabel, autoFocus = false }: ExpressionEditorProps) {
    const store = useAppStore();
    const hostRef = useRef<HTMLDivElement>(null);
    const textRef = useRef<monaco.editor.ITextModel | null>(null);
    // What the editor has reported that has not yet come back as `value`. The owner redraws a moment after each
    // key, so on a slow machine a value can come back when the text has already moved on.
    const reported = useRef(new Set<string>());
    const [loadState, setLoadState] = useState<LoadState>("loading");
    // What the editor is created with and reports to. It is created once, so it reads these when it needs them.
    const latest = useRef({ value, onChange });
    useEffect(() => {
        latest.current = { value, onChange };
    });

    useEffect(() => {
        let cancelled = false;
        let dispose: (() => void) | undefined;
        import("./monaco-setup").then(
            ({ monaco, DAX_LANGUAGE, EDITOR_THEME, setTextMetadataSource }) => {
                if (cancelled || !hostRef.current) return;
                const text = monaco.editor.createModel(latest.current.value, DAX_LANGUAGE);
                // Named for this text, so completion works here whether or not the DAX editor is on screen.
                setTextMetadataSource(text, () => selectMetadata(store.getState()));
                // The suggestion list is placed against the window, and a dialog is a frame of its own for anything placed
                // that way inside it, which would put the list well away from the cursor. So the list is drawn on the page itself.
                const overflow = document.createElement("div");
                overflow.className = "monaco-editor xp-expression-overflow";
                document.body.appendChild(overflow);
                const editor = monaco.editor.create(hostRef.current, { ...OPTIONS, model: text, theme: EDITOR_THEME, ariaLabel, overflowWidgetsDomNode: overflow });
                const changes = text.onDidChangeContent(() => {
                    const next = text.getValue();
                    reported.current.add(next);
                    latest.current.onChange(next);
                });
                textRef.current = text;
                dispose = () => {
                    textRef.current = null;
                    changes.dispose();
                    editor.dispose();
                    text.dispose();
                    overflow.remove();
                };
                if (autoFocus) editor.focus();
                setLoadState("ready");
            },
            () => {
                if (!cancelled) setLoadState("failed");
            },
        );
        return () => {
            cancelled = true;
            dispose?.();
        };
    }, [store, ariaLabel, autoFocus]);

    // A value set from outside replaces the text. What was typed here is left alone, even when it comes back
    // a keystroke behind: replacing the text with it would drop what was typed since and move the cursor.
    useEffect(() => {
        const text = textRef.current;
        if (!text) return;
        if (text.getValue() === value) reported.current.clear();
        else if (!reported.current.has(value)) text.setValue(value);
    }, [value]);

    return (
        <div className="xp-expression" data-testid="measure-expression" data-state={loadState}>
            {loadState === "failed" ? (
                // The editor could not be loaded: the expression can still be written.
                <textarea className="xp-expression-plain" aria-label={ariaLabel} spellCheck={false} autoFocus={autoFocus} value={value} onChange={(event) => onChange(event.target.value)} />
            ) : (
                <div ref={hostRef} className="xp-expression-host" {...TAB_IS_THE_EDITORS} />
            )}
        </div>
    );
}
