import { type ReactNode } from "react";
import { useAuth } from "@/hooks/auth.context";

interface AuthGateProps {
    children: ReactNode;
}

export function AuthGate({ children }: AuthGateProps) {
    const { isLoading, isAuthenticated, signIn, isSigningIn, signInError } = useAuth();

    if (isLoading) {
        return <div className="xp-notice-page"><p>Connecting to Fabric…</p></div>;
    }

    if (!isAuthenticated) {
        return (
            <div className="xp-notice-page">
                <h1>Sign in to open Explore+</h1>
                <p>Use your Fabric account to access this app and its connected semantic models.</p>
                <button type="button" className="xp-btn xp-btn-primary" onClick={signIn} disabled={isSigningIn} aria-busy={isSigningIn}>
                    {isSigningIn ? "Signing in…" : "Sign in with Fabric"}
                </button>
                {signInError && (
                    <p role="alert">
                        We couldn't sign you in: {signInError.message} Please try again and allow pop-ups for this site.
                    </p>
                )}
            </div>
        );
    }

    return <>{children}</>;
}
