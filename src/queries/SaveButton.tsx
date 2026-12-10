import { useEffect } from "react";
import { selectActiveTab, useApp } from "@/app/store";
import { Icon } from "@/layout/Icon";
import { SAVE_EVENT, saveAction } from "./save-flow";
import { useSaveFlow } from "./useSaveFlow";

/** The ribbon's Save. Ctrl+S in the editor arrives here as a window event and does the same thing. */
export function SaveButton() {
    const action = useApp((s) => saveAction(selectActiveTab(s)));
    const readOnly = useApp((s) => selectActiveTab(s)?.readOnly ?? false);
    const { save, saving, dialog } = useSaveFlow();

    useEffect(() => {
        const onSave = () => void save();
        window.addEventListener(SAVE_EVENT, onSave);
        return () => window.removeEventListener(SAVE_EVENT, onSave);
    }, [save]);

    const reason = readOnly
        ? "A preview of an earlier version cannot be saved. Restore it from the query's version history."
        : action === "none"
          ? "There is nothing to save."
          : action === "ask-name"
            ? "Save this query"
            : "Save over the saved query. What it replaces is kept as a version.";

    return (
        <>
            <button type="button" className="tb" data-testid="save-button" disabled={action === "none" || saving} title={reason} onClick={() => void save()}>
                <Icon name="save" />Save
            </button>
            {dialog}
        </>
    );
}
