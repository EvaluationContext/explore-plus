import { selectActiveTab, useApp } from "@/app/store";
import { Icon } from "@/layout/Icon";
import { queryState, READ_ONLY, type QueryState } from "./query-state";
import { RegenerateButton } from "./RegenerateButton";
import "./builder.css";

const MESSAGES: Readonly<Record<Exclude<QueryState, "empty">, { lead: string; rest: string }>> = {
    attached: { lead: "This query is generated from the builder.", rest: " Editing the DAX by hand detaches it." },
    outOfDate: { lead: "The builder is out of date:", rest: " the DAX was edited by hand." },
    daxOnly: { lead: "This query is DAX only.", rest: "" },
    readOnly: { lead: READ_ONLY, rest: "" },
};

/**
 * The line above the run bar that says how the query stands with the builder, with the action that
 * state allows. It also carries the store's notice, such as a Define command that could not run.
 */
export function BuilderNotice() {
    const tab = useApp(selectActiveTab);
    const notice = useApp((s) => s.notice);
    const setNotice = useApp((s) => s.setNotice);
    const state = queryState(tab);

    return (
        <>
            {state !== "empty" && (
                <div className="banner" role="status" data-testid="builder-notice" data-state={state}>
                    <Icon name={state === "outOfDate" ? "warn" : "info"} />
                    <span><b>{MESSAGES[state].lead}</b>{MESSAGES[state].rest}</span>
                    {state === "outOfDate" && (
                        <>
                            <span className="sp" />
                            <RegenerateButton testId="notice-regenerate" />
                        </>
                    )}
                </div>
            )}
            {notice && (
                <div className={`banner xp-notice ${notice.kind}`} role={notice.kind === "error" ? "alert" : "status"} data-testid="app-notice" data-kind={notice.kind}>
                    <Icon name={notice.kind === "error" ? "warn" : "info"} />
                    <span>{notice.text}</span>
                    <span className="sp" />
                    <button type="button" className="xp-ib" aria-label="Dismiss" data-testid="app-notice-dismiss" onClick={() => setNotice(null)}><Icon name="close" /></button>
                </div>
            )}
        </>
    );
}
