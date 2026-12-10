import { useMemo, useState } from "react";
import { selectActiveTab, selectMetadataState, useApp, type DefineMode } from "@/app/store";
import { Icon } from "@/layout/Icon";
import { usePopup } from "@/layout/usePopup";
import { visibleTables } from "@/model/visible";
import { MeasureDialog } from "./MeasureDialog";
import { DEFINITIONS_UNREADABLE, METADATA_UNAVAILABLE, READ_ONLY } from "./query-state";
import "./builder.css";

const COMMANDS: readonly { mode: DefineMode; label: string; description: string }[] = [
    { mode: "define", label: "Define measure", description: "Copy a model measure into DEFINE" },
    { mode: "dependents", label: "Define dependent measures", description: "Also define every measure it references" },
    { mode: "expand", label: "Define and expand measure", description: "Inline the referenced measures into one expression" },
];

/**
 * The ribbon's Define measure menu. A Define command first asks which model measure it is for,
 * because nothing in the app holds a selected measure; New query measure opens the measure editor.
 */
export function DefineMenu() {
    const { open, toggle, close, ref } = usePopup<HTMLSpanElement>();
    const tab = useApp(selectActiveTab);
    const metadataState = useApp(selectMetadataState);
    const defineMeasure = useApp((s) => s.defineMeasure);
    const [mode, setMode] = useState<DefineMode | null>(null);
    const [search, setSearch] = useState("");
    const [creating, setCreating] = useState(false);

    const metadata = metadataState?.status === "ready" ? metadataState.metadata : null;
    // The measures a viewer is offered. A hidden measure one of them refers to is still found when it is defined.
    const measures = useMemo(() => (metadata ? visibleTables(metadata).flatMap((table) => table.measures) : []), [metadata]);
    const needle = search.trim().toLowerCase();
    const found = measures.filter((measure) => measure.name.toLowerCase().includes(needle));

    // Why nothing here can change the query at all, then why the Define commands in particular cannot.
    const blocked = !tab ? "No query is open." : tab.readOnly ? READ_ONLY : metadataState?.status === "loading" ? "The model is still loading." : !metadata ? `${METADATA_UNAVAILABLE}.` : null;
    const defineBlocked = blocked ?? (metadata?.definitionsReadable ? (measures.length === 0 ? "This model has no measures." : null) : DEFINITIONS_UNREADABLE);

    const openMenu = () => {
        setMode(null);
        setSearch("");
        toggle();
    };

    return (
        <span ref={ref} style={{ position: "relative" }}>
            <button type="button" className="tb" data-testid="define-button" aria-haspopup="menu" aria-expanded={open} onClick={openMenu}>
                <span className="fx">fx</span>Define measure<Icon name="chevD" size={12} />
            </button>
            {open && mode === null && (
                <div className="menu open xp-define" role="menu" aria-label="Define measure" data-testid="define-menu">
                    {COMMANDS.map((command) => (
                        <button
                            key={command.mode}
                            type="button"
                            role="menuitem"
                            className={`mi${defineBlocked ? " off" : ""}`}
                            // Not `disabled`: the item stays focusable so the reason below is reachable by keyboard.
                            aria-disabled={!!defineBlocked}
                            aria-describedby={defineBlocked ? "xp-define-reason" : undefined}
                            data-testid={`define-command-${command.mode}`}
                            onClick={() => {
                                if (!defineBlocked) setMode(command.mode);
                            }}
                        >
                            <span className="fx">fx</span>
                            <span>{command.label}<span className="ms">{command.description}</span></span>
                            <span className="sp" />
                            <Icon name="chevR" size={12} />
                        </button>
                    ))}
                    <button
                        type="button"
                        role="menuitem"
                        className={`mi${blocked ? " off" : ""}`}
                        aria-disabled={!!blocked}
                        data-testid="define-new-measure"
                        onClick={() => {
                            if (blocked) return;
                            setCreating(true);
                            close();
                        }}
                    >
                        <Icon name="plus" />
                        <span>New query measure</span>
                    </button>
                    {defineBlocked && <div className="mf" id="xp-define-reason" data-testid="define-disabled-reason">{defineBlocked}</div>}
                </div>
            )}
            {open && mode !== null && (
                <div className="menu open xp-define" role="menu" aria-label="Choose a measure" data-testid="define-measures">
                    <div className="xp-define-step">
                        <button type="button" className="xp-ib" aria-label="Back to the Define commands" data-testid="define-back" onClick={() => setMode(null)}><Icon name="chevL" /></button>
                        <b>{COMMANDS.find((command) => command.mode === mode)?.label}</b>
                    </div>
                    <label className="find">
                        <Icon name="search" />
                        <input autoFocus type="search" placeholder="Search measures" aria-label="Search measures" value={search} onChange={(event) => setSearch(event.target.value)} />
                    </label>
                    <div className="xp-pick-list">
                        {found.map((measure) => (
                            <button
                                key={measure.name}
                                type="button"
                                role="menuitem"
                                className="mi"
                                data-testid={`define-measure-${measure.name}`}
                                onClick={() => {
                                    defineMeasure(measure.name, mode);
                                    close();
                                }}
                            >
                                <Icon name="calc" />
                                <span className="ell">{measure.name}</span>
                                <span className="sp" />
                                <span className="dim">{measure.table}</span>
                            </button>
                        ))}
                        {found.length === 0 && <div className="xp-hint">No measures match "{search}".</div>}
                    </div>
                </div>
            )}
            {creating && <MeasureDialog target={{ mode: "new" }} onClose={() => setCreating(false)} />}
        </span>
    );
}
