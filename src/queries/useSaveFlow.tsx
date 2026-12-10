import { useCallback, useRef, useState, type ReactNode } from "react";
import { useServices } from "@/app/services";
import { selectActiveTab, useAppStore, type Notice } from "@/app/store";
import { QueryFormDialog } from "./QueryFormDialog";
import { saveAction, saveNewActive, saveOverActive, sentence, suggestedName, type SaveResult } from "./save-flow";

interface SaveFlow {
    /**
     * Saves the active tab the way the Save button does: straight over a saved query, or after asking
     * for a name for a query that has not been saved. Resolves true only when the tab's content is stored.
     */
    readonly save: () => Promise<boolean>;
    readonly saving: boolean;
    /** The name dialog. Render it somewhere in the component that uses the hook. */
    readonly dialog: ReactNode;
}

/** The one save flow, shared by the Save button, Ctrl+S and the Save choice when closing a tab. */
export function useSaveFlow(): SaveFlow {
    const app = useAppStore();
    const { store: queries } = useServices();
    const [asking, setAsking] = useState<{ suggested: string; resolve: (saved: boolean) => void } | null>(null);
    const [saving, setSaving] = useState(false);
    // A ref as well as state: two saves started in the same tick must not both run, or one edit becomes two versions.
    const busy = useRef(false);
    const failureNotice = useRef<Notice | null>(null);

    const report = useCallback((result: SaveResult, name: string): boolean => {
        const { notice, setNotice } = app.getState();
        if (result.status === "saved") {
            // A failure this flow reported is out of date once a save goes through.
            if (failureNotice.current && notice === failureNotice.current) setNotice(null);
            failureNotice.current = null;
            return true;
        }
        const next: Notice = result.status === "failed"
            ? { kind: "error", text: `"${name}" was not saved: ${sentence(result.message)}` }
            : { kind: "error", text: `"${name}" was saved, but the store then reported a problem: ${sentence(result.message)} Saving again is safe.` };
        failureNotice.current = next;
        setNotice(next);
        return result.status !== "failed";
    }, [app]);

    const save = useCallback(async (): Promise<boolean> => {
        if (busy.current) return false;
        const tab = selectActiveTab(app.getState());
        const action = saveAction(tab);
        if (!tab || action === "none") return false;
        busy.current = true;
        if (action === "ask-name") {
            return new Promise<boolean>((resolve) => setAsking({ suggested: suggestedName(tab.name), resolve }));
        }
        setSaving(true);
        try {
            return report(await saveOverActive(app, queries), tab.name);
        } finally {
            busy.current = false;
            setSaving(false);
        }
    }, [app, queries, report]);

    const finish = (saved: boolean) => {
        busy.current = false;
        asking?.resolve(saved);
        setAsking(null);
    };

    const dialog = asking && (
        <QueryFormDialog
            testId="save"
            title="Save query"
            intro="The query is saved for the selected model. Only you can see it."
            submitLabel="Save"
            name={asking.suggested}
            description=""
            onSubmit={async (values) => {
                const result = await saveNewActive(app, values);
                report(result, values.name);
                // A failure keeps the dialog open with the name still in it, so the viewer can try again.
                if (result.status === "failed") return result.message;
                finish(true);
                return null;
            }}
            onCancel={() => finish(false)}
        />
    );

    return { save, saving, dialog };
}
