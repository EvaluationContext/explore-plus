import { FluentProvider } from "@fluentui/react-components";
import { useEffect, useState } from "react";
import { ServicesContext, type Services } from "./app/services";
import { AppStoreContext, createAppStore } from "./app/store";
import { Shell } from "./layout/Shell";
import { exploreTheme } from "./layout/theme";

interface AppProps {
    /** Fixture services locally, Rayfin services when deployed. Must be stable for the life of the app. */
    services: Services;
}

function App({ services }: AppProps) {
    const [store] = useState(() => {
        const created = createAppStore(services);
        services.onStoreCreated?.(created);
        return created;
    });

    useEffect(() => {
        void store.getState().init();
    }, [store]);

    return (
        <FluentProvider theme={exploreTheme} style={{ height: "100%" }}>
            <ServicesContext.Provider value={services}>
                <AppStoreContext.Provider value={store}>
                    <Shell />
                </AppStoreContext.Provider>
            </ServicesContext.Provider>
        </FluentProvider>
    );
}

export default App;
