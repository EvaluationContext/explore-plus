import type { KeyValueStorage } from "@/queries/local-store";
import { MemoryStorage } from "@/queries/memory-storage";

/** This browser's localStorage, or an in-memory stand-in when storage is blocked (private mode, a sandboxed frame). */
export function browserStorage(): KeyValueStorage {
    try {
        window.localStorage.getItem("explore+/probe");
        return window.localStorage;
    } catch {
        // The app still works, it just forgets on reload.
        return new MemoryStorage();
    }
}
