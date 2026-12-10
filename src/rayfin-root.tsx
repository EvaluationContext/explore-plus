import { useState } from "react";
import { ErrorBoundary } from "react-error-boundary";
import App from "./App";
import { createRayfinServices } from "./app/rayfin-services";
import { AuthGate } from "./components/auth-gate.component";
import { ErrorFallback } from "./ErrorFallback";
import { AuthProvider } from "./hooks/use-auth";
import { bootstrapAuth } from "./services/rayfin-auth.service";

const rayfinAuthService = bootstrapAuth();

/** Only rendered once the viewer is signed in, so the first connector call already has a session. */
function SignedInApp() {
    const [services] = useState(createRayfinServices);
    return <App services={services} />;
}

/** Root for rayfin mode: Fabric sign-in, then the app talking to the connectors in rayfin.yml. */
export function RayfinRoot() {
    return (
        <ErrorBoundary FallbackComponent={ErrorFallback}>
            <AuthProvider rayfinAuthService={rayfinAuthService}>
                <AuthGate>
                    <SignedInApp />
                </AuthGate>
            </AuthProvider>
        </ErrorBoundary>
    );
}
