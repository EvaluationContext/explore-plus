import { useCallback, useEffect, useRef, useState } from "react";
import { useServices } from "@/app/services";
import { selectActiveTab, useApp, useAppStore } from "@/app/store";
import { FormatConsentDialog } from "./FormatConsentDialog";
import "./editor.css";

type LoadState = "loading" | "ready" | "failed";

/**
 * Fluent's focus manager (Tabster) takes over the Tab key for the whole app and moves focus itself, which would
 * stop Tab from indenting or accepting a suggestion. This marks the editor as an area it leaves alone.
 */
const TAB_IS_THE_EDITORS = { "data-tabster": JSON.stringify({ uncontrolled: { completely: true } }) };

/**
 * The DAX editor. Monaco and everything that touches it live in `mount-editor`, which is loaded on demand
 * so the editor is not part of the app's first download.
 */
export function EditorView() {
    const store = useAppStore();
    const { store: settings } = useServices();
    const hostRef = useRef<HTMLDivElement>(null);
    const [loadState, setLoadState] = useState<LoadState>("loading");
    /** Set while the consent dialog is open: called with the viewer's answer. */
    const [answerConsent, setAnswerConsent] = useState<((agreed: boolean) => void) | null>(null);

    const askFormatConsent = useCallback(() => new Promise<boolean>((resolve) => setAnswerConsent(() => resolve)), []);

    useEffect(() => {
        let cancelled = false;
        let unmount: (() => void) | undefined;
        import("./mount-editor").then(
            ({ mountEditor }) => {
                if (cancelled || !hostRef.current) return;
                unmount = mountEditor(hostRef.current, { store, settings, askFormatConsent });
                setLoadState("ready");
            },
            () => {
                if (!cancelled) setLoadState("failed");
            },
        );
        return () => {
            cancelled = true;
            unmount?.();
        };
    }, [store, settings, askFormatConsent]);

    const answer = (agreed: boolean) => {
        answerConsent?.(agreed);
        setAnswerConsent(null);
    };

    return (
        <div className="xp-editor" data-testid="dax-editor" data-state={loadState}>
            {/* monaco-component carries the theme's colours to the right-click menu, which Monaco attaches here, beside the editor rather than in it */}
            {loadState === "failed" ? <PlainEditor /> : <div ref={hostRef} className="xp-editor-host monaco-component" {...TAB_IS_THE_EDITORS} />}
            {loadState === "loading" && <div className="xp-editor-status">Loading the editor...</div>}
            <FormatConsentDialog open={answerConsent !== null} onAnswer={answer} />
        </div>
    );
}

/** Shown only if the editor could not be loaded: the query can still be read, edited and run. */
function PlainEditor() {
    const tab = useApp(selectActiveTab);
    const setDax = useApp((s) => s.setDax);
    const waiting = useApp((s) => s.daxInsert);
    const takeDaxInsert = useApp((s) => s.takeDaxInsert);
    const box = useRef<HTMLTextAreaElement>(null);
    // Text the app asked to insert replaces the selection here too.
    useEffect(() => {
        const area = box.current;
        if (!tab || tab.readOnly || waiting?.tabId !== tab.id || !area) return;
        const text = takeDaxInsert(tab.id);
        if (text === null) return;
        const { selectionStart, selectionEnd, value } = area;
        setDax(value.slice(0, selectionStart) + text + value.slice(selectionEnd));
        const caret = selectionStart + text.length;
        requestAnimationFrame(() => {
            area.focus();
            area.setSelectionRange(caret, caret);
        });
    }, [tab, waiting, takeDaxInsert, setDax]);
    return (
        <>
            <div className="xp-editor-status" role="alert">The code editor could not be loaded, so this is a plain text box. Reload the page to try again.</div>
            <textarea
                ref={box}
                className="xp-editor-plain"
                aria-label="DAX query"
                spellCheck={false}
                readOnly={!tab || tab.readOnly}
                value={tab?.content.dax ?? ""}
                onChange={(event) => setDax(event.target.value)}
            />
        </>
    );
}
