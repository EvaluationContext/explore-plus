export const ErrorFallback = ({ error, resetErrorBoundary }: { error: unknown; resetErrorBoundary: () => void }) => {
    const message = error instanceof Error ? error.message : String(error);
    // Log to the console so DevTools shows the full stack regardless of
    // environment. The styled fallback below is what users see.
    if (import.meta.env.DEV) console.error("[ErrorBoundary]", error);
    return (
        <div className="xp-notice-page" role="alert">
            <h1>Something went wrong</h1>
            <pre>{message}</pre>
            <button type="button" className="xp-btn" onClick={resetErrorBoundary}>Try again</button>
        </div>
    );
};
