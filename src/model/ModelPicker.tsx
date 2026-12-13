import { useMemo, useState } from "react";
import { useApp, selectSelectedModel } from "@/app/store";
import { Icon } from "@/layout/Icon";
import { usePopup } from "@/layout/usePopup";
import { groupByWorkspace, searchModels } from "./registry";

/** The model picker at the top of the Queries pane: registered models by workspace, searchable. */
export function ModelPicker() {
    const models = useApp((s) => s.models);
    const probes = useApp((s) => s.probes);
    const savedCounts = useApp((s) => s.savedCounts);
    const selected = useApp(selectSelectedModel);
    const selectModel = useApp((s) => s.selectModel);
    const probeModel = useApp((s) => s.probeModel);
    const { open, toggle, close, ref } = usePopup();
    const [search, setSearch] = useState("");

    const groups = useMemo(() => groupByWorkspace(searchModels(models, search)), [models, search]);
    const availableCount = models.filter((model) => probes[model.id]?.status === "available").length;
    // A model with no saved queries, or whose count could not be read, shows no count at all.
    const selectedCount = selected ? (savedCounts[selected.id] ?? 0) : 0;

    return (
        <div ref={ref} style={{ padding: "0 10px 8px", position: "relative" }}>
            <button type="button" className="picker" data-testid="model-picker" aria-haspopup="listbox" aria-expanded={open} onClick={toggle}>
                <Icon name="cube" />
                <span className="ell">
                    <small>
                        {selected ? selected.workspaceName : "No model selected"}
                        {selectedCount > 0 && <span data-testid="model-picker-saved" data-count={selectedCount}> · {selectedCount} saved</span>}
                    </small>
                    <span className="nm">{selected ? selected.name : "Choose a model"}</span>
                </span>
                <span className="sp" />
                <Icon name="chevD" size={12} />
            </button>
            {open && models.length === 0 && (
                <div className="menu open" style={{ left: 10, width: 330 }} data-testid="model-picker-menu">
                    <div className="mf" style={{ border: 0, margin: 0 }} data-testid="model-picker-none">
                        No models are registered with this app. The app owner registers them in rayfin/models.yml and deploys it again.
                    </div>
                </div>
            )}
            {open && models.length > 0 && (
                <div className="menu open" style={{ left: 10, width: 330 }} data-testid="model-picker-menu">
                    <label className="find" style={{ margin: 4 }}>
                        <Icon name="search" />
                        <input autoFocus type="search" placeholder="Search models" aria-label="Search models" value={search} onChange={(e) => setSearch(e.target.value)} />
                    </label>
                    <div role="listbox" aria-label="Semantic models">
                        {groups.length === 0 && <div className="mf" style={{ border: 0, margin: 0 }}>No models match "{search}".</div>}
                        {groups.map((group) => (
                            <div key={group.workspaceName} role="group" aria-label={group.workspaceName}>
                                <div className="mh">{group.workspaceName}</div>
                                {group.models.map((model) => {
                                    const probe = probes[model.id];
                                    const available = probe?.status === "available";
                                    const isSelected = model.id === selected?.id;
                                    const saved = savedCounts[model.id] ?? 0;
                                    return (
                                        // Retry sits beside the option, not inside it: a control inside an aria-disabled option is itself disabled.
                                        <div key={model.id} className={`mi${isSelected ? " on" : ""}${available ? "" : " off"}`}>
                                            <div
                                                role="option"
                                                aria-selected={isSelected}
                                                aria-disabled={!available}
                                                data-testid={`model-option-${model.id}`}
                                                className="xp-option"
                                                onClick={() => {
                                                    if (!available) return;
                                                    selectModel(model.id);
                                                    close();
                                                }}
                                            >
                                                <Icon name={available ? "cube" : "lock"} />
                                                <span>
                                                    {model.name}
                                                    {probe?.status === "unavailable" && <span className="ms">{probe.message}</span>}
                                                    {probe?.status === "unavailable" && probe.detail && (
                                                        <span className="ms" data-testid={`model-detail-${model.id}`}>
                                                            {probe.detail}
                                                        </span>
                                                    )}
                                                    {(!probe || probe.status === "checking") && <span className="ms">Checking access…</span>}
                                                </span>
                                                {/* Shown for a model the viewer cannot query too: the queries are theirs whatever the model allows today. */}
                                                {saved > 0 && (
                                                    <span className="dim xp-saved-count" title={`${saved} saved ${saved === 1 ? "query" : "queries"}`} data-testid={`model-saved-${model.id}`} data-count={saved}>
                                                        {saved} saved
                                                    </span>
                                                )}
                                            </div>
                                            {/* Offered for a refusal too: access granted after the app opened shows without a reload. */}
                                            {probe?.status === "unavailable" && (
                                                <button type="button" className="lnk" data-testid={`model-retry-${model.id}`} onClick={() => void probeModel(model.id)}>
                                                    Retry
                                                </button>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        ))}
                    </div>
                    <div className="mf">
                        {availableCount} of {models.length} registered models are available to you. Queries run as you. Models are registered by the app owner.
                    </div>
                </div>
            )}
        </div>
    );
}
