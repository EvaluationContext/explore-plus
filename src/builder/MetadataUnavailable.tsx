import { useApp } from "@/app/store";
import { Icon } from "@/layout/Icon";
import { METADATA_UNAVAILABLE } from "./query-state";
import "./builder.css";

/** What the Data pane and the builder show when the model's metadata could not be loaded: the reason, and a way to try again. */
export function MetadataUnavailable({ message, testId }: { message: string; testId: string }) {
    const loadMetadata = useApp((s) => s.loadMetadata);
    return (
        <div className="xp-unavailable" role="status" data-testid={testId}>
            <b><Icon name="warn" />{METADATA_UNAVAILABLE}</b>
            <span>{message}</span>
            <span>You can still write and run DAX in the editor.</span>
            <button type="button" className="btn" data-testid={`${testId}-retry`} onClick={() => void loadMetadata(true)}>Retry</button>
        </div>
    );
}
