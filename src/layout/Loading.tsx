import type { CSSProperties, ReactNode } from "react";
import "./loading.css";

/** A grey bar where a line of text or a control will be once it has loaded. */
export function Skeleton({ width, height }: { width: CSSProperties["width"]; height?: number }) {
    return <span className="xp-skel" aria-hidden="true" style={{ width, height }} />;
}

/** The ring that turns beside a line of text that says what is loading. */
export function Spinner() {
    return <span className="xp-spinner" aria-hidden="true" />;
}

/**
 * The outline of content that is still being read: bars in the shape of what will replace them. `label` says what
 * is loading to a screen reader, which the bars cannot.
 */
export function LoadingOutline({ label, testId, className, children }: { label: string; testId: string; className?: string; children: ReactNode }) {
    return (
        <div className={`xp-loading${className ? ` ${className}` : ""}`} role="status" data-testid={testId}>
            <span className="xp-loading-text">{label}</span>
            {children}
        </div>
    );
}
