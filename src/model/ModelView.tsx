import { selectMetadataState, useApp } from "@/app/store";
import { MetadataUnavailable } from "@/builder/MetadataUnavailable";
import { Spinner } from "@/layout/Loading";
import { ModelDiagram } from "./view/ModelDiagram";
import "./view/model-view.css";

/** The Model view: the selected model as a diagram of table cards and relationship lines, like Power BI's model view. */
export function ModelView() {
    const modelId = useApp((s) => s.selectedModelId);
    const state = useApp(selectMetadataState);
    return (
        <div className="model xp-model" data-testid="model-view" data-status={state?.status ?? "none"}>
            {(!modelId || !state) && <div className="xp-placeholder">Choose a model to see its tables and relationships.</div>}
            {/* A ring and a line of text, not an outline: nothing is known yet about how many tables there are or where they go. */}
            {state?.status === "loading" && <div className="xp-model-loading" role="status" data-testid="model-loading"><Spinner />Loading the model's tables…</div>}
            {state?.status === "unavailable" && <MetadataUnavailable message={state.message} testId="model-unavailable" />}
            {/* Keyed by model, so one model's zoom, filter and arrangement are not applied to another. */}
            {modelId && state?.status === "ready" && <ModelDiagram key={modelId} modelId={modelId} metadata={state.metadata} />}
        </div>
    );
}
