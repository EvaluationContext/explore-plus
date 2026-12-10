export type FormatResult = { readonly status: "ok"; readonly text: string } | { readonly status: "error"; readonly message: string };

/**
 * Whether Format is offered at all. Format sends the query text to a service outside Fabric, so a
 * deployment can turn it off with `RAYFIN_PUBLIC_FORMAT=off` in rayfin/.env, and the documentation site's
 * demo build always has it off. The ribbon button is then disabled with the reason, and the key and the
 * command palette entry do nothing.
 */
export const FORMAT_AVAILABLE = import.meta.env.VITE_RAYFIN_FORMAT !== "off";
export const FORMAT_UNAVAILABLE_REASON = "Formatting is turned off for this app.";

/** How long Format waits for the service before giving up. */
export const FORMAT_TIMEOUT_MS = 20_000;

/** The setting that records the viewer agreeing to send query text outside Fabric. */
export const FORMAT_CONSENT_SETTING = "formatConsent";

// Checked against the service on 2026-12-09. The older www.daxformatter.com/api/daxformatter address answers
// with a redirect to this one, and a browser drops the body of a redirected POST, so it must be called directly.
export const FORMAT_ENDPOINT = "https://api.daxformatter.com/api/DaxTextFormat";

function requestBody(dax: string) {
    return { Dax: dax, ListSeparator: ",", DecimalSeparator: ".", MaxLineLength: 0, SkipSpaceAfterFunctionName: 0 };
}

interface FormatterError {
    readonly line?: number;
    readonly column?: number;
    readonly message?: string;
}

/** A syntax error lists every token the parser would have accepted, which can run to thousands of characters. */
const MAX_ERROR_LENGTH = 160;

/** The service answers `{ formatted: string, errors: [{ line, column, message }] }`, with line and column counted from zero. */
function readResponse(body: unknown): FormatResult {
    const response = (body ?? {}) as { formatted?: unknown; errors?: unknown };
    const errors = Array.isArray(response.errors) ? (response.errors as FormatterError[]) : [];
    if (errors.length) {
        const first = errors[0] ?? {};
        const where = typeof first.line === "number" ? ` (line ${first.line + 1}${typeof first.column === "number" ? `, column ${first.column + 1}` : ""})` : "";
        const text = first.message ?? "syntax error";
        const reason = text.length > MAX_ERROR_LENGTH ? `${text.slice(0, MAX_ERROR_LENGTH).trimEnd()}…` : text;
        return { status: "error", message: `DAX Formatter could not read the query: ${reason}${where}.` };
    }
    if (typeof response.formatted !== "string" || response.formatted.trim() === "") {
        return { status: "error", message: "DAX Formatter did not return a formatted query." };
    }
    // The service ends its output with a line break and uses Windows line endings; the editor wants neither.
    return { status: "ok", text: response.formatted.replace(/\r\n?/g, "\n").trimEnd() };
}

/**
 * Sends the query to DAX Formatter and returns the formatted text. This is the one place query text
 * leaves Fabric, so callers obtain the viewer's agreement first. Never throws.
 */
export async function formatDax(text: string, fetchImpl: typeof fetch = fetch): Promise<FormatResult> {
    if (text.trim() === "") return { status: "error", message: "There is no query to format." };
    // Without a limit, a request that never answers would leave Format busy until the page is reloaded.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FORMAT_TIMEOUT_MS);
    try {
        const response = await fetchImpl(FORMAT_ENDPOINT, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify(requestBody(text)),
            signal: controller.signal,
        });
        if (!response.ok) return { status: "error", message: `DAX Formatter answered with an error (HTTP ${response.status}).` };
        return readResponse(await response.json());
    } catch (error) {
        if (controller.signal.aborted) return { status: "error", message: "DAX Formatter did not answer in time." };
        const reason = error instanceof Error && error.message ? ` (${error.message})` : "";
        return { status: "error", message: `DAX Formatter could not be reached${reason}.` };
    } finally {
        clearTimeout(timer);
    }
}
