import { createContext, useContext } from "react";
import type { ExecuteQuery } from "@/model/rayfin/client";
import type { ModelClient } from "@/model/types";
import type { QueryStore } from "@/queries/types";
import type { AppStore } from "./store";

/** The backends the UI talks to. Fixture mode and rayfin mode each supply their own set. */
export interface Services {
    readonly models: ModelClient;
    readonly store: QueryStore;
    /** Shown at the right of the ribbon tabs: who the queries run as, or what the data is in fixture mode. */
    readonly contextNote: string;
    /** Called once with the app store. Fixture mode uses it to expose the store to browser tests. */
    readonly onStoreCreated?: (store: AppStore) => void;
    /** Present only in a deployed app that has Platform checks turned on: runs DAX through a connector directly, for the checks in the Help tab. */
    readonly platformChecks?: { readonly execute: ExecuteQuery };
}

export const ServicesContext = createContext<Services | null>(null);

export function useServices(): Services {
    const services = useContext(ServicesContext);
    if (!services) throw new Error("useServices must be used inside a ServicesContext provider.");
    return services;
}
