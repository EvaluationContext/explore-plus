/** File downloads for the exports: whether they are possible here, a safe file name, and the download itself. */

export const DOWNLOADS_UNAVAILABLE = "File downloads are not available here.";

/** `?downloads=off` withholds the file exports, so the withheld state can be seen and tested anywhere. */
const SWITCH_PARAM = "downloads";

/** How long a download's object URL is kept. The browser reads the blob after the click returns, so it cannot be revoked at once. */
const REVOKE_AFTER_MS = 30_000;

/** What `detectDownloads` reads from the window, so a test can pass a stand-in. */
export interface DownloadEnvironment {
    readonly location: { readonly search: string };
    /** The frame the app is embedded in. Null at the top level and in a frame of another origin. */
    readonly frameElement: Element | null;
}

/**
 * Whether a file download can work in this window. The case this exists for is a sandboxed frame
 * without `allow-downloads`, where the browser drops the download silently. That is only visible
 * from inside when the frame is same-origin; otherwise downloads are assumed to work.
 */
export function detectDownloads(env: DownloadEnvironment): boolean {
    if (new URLSearchParams(env.location.search).get(SWITCH_PARAM) === "off") return false;
    try {
        const frame = env.frameElement;
        if (frame?.hasAttribute("sandbox")) {
            const allowed = (frame.getAttribute("sandbox") ?? "").toLowerCase().split(/\s+/);
            return allowed.includes("allow-downloads");
        }
    } catch {
        // Reading the embedding frame can be refused. Nothing is known then, so downloads are assumed to work.
    }
    return true;
}

// Decided once, when the app starts: the answer cannot change while the page is open.
const available = typeof window === "undefined" ? false : detectDownloads(window);

export function canDownloadFiles(): boolean {
    return available;
}

const RESERVED_NAMES = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const MAX_NAME_LENGTH = 100;

/**
 * A file name (without extension) that Windows accepts: none of `<>:"/\|?*` or control
 * characters, no trailing dot or space, and not a device name. An empty result gives `fallback`.
 */
export function safeFileName(name: string, fallback = "query"): string {
    const cleaned = name
        // White space first: a tab or a line break separates words, so it becomes a space rather than nothing.
        .replace(/\s+/g, " ")
        // eslint-disable-next-line no-control-regex -- control characters are exactly what has to go
        .replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, "")
        .replace(/ {2,}/g, " ")
        .slice(0, MAX_NAME_LENGTH)
        .replace(/[. ]+$/, "")
        .trimStart();
    if (!cleaned) return fallback;
    return RESERVED_NAMES.test(cleaned) ? `${cleaned}_` : cleaned;
}

/** Hands the content to the browser as a file download named `fileName`. */
export function downloadFile(fileName: string, content: Uint8Array | string, mimeType: string): void {
    const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    anchor.hidden = true;
    document.body.append(anchor);
    try {
        anchor.click();
    } finally {
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
    }
}
