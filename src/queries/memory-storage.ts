import type { KeyValueStorage } from "./local-store";

/** In-memory stand-in for `localStorage`, for tests and for frames where `localStorage` is blocked. */
export class MemoryStorage implements KeyValueStorage {
    private readonly items = new Map<string, string>();
    private writesUntilFailure = 0;

    getItem(key: string): string | null {
        return this.items.get(key) ?? null;
    }

    setItem(key: string, value: string): void {
        if (this.writesUntilFailure > 0 && --this.writesUntilFailure === 0) {
            throw new Error("Simulated storage failure.");
        }
        this.items.set(key, value);
    }

    removeItem(key: string): void {
        this.items.delete(key);
    }

    /** Test hook: the nth `setItem` from now throws once and stores nothing, like a save cut off part-way. */
    failOnWrite(n: number): void {
        this.writesUntilFailure = n;
    }
}
