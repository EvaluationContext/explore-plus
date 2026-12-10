/** Excel rejects these characters in a sheet name, and names longer than 31 characters. */
export function safeSheetName(name: string, fallback = "Result"): string {
    const cleaned = name
        .replace(/[\\/?*[\]:]/g, " ")
        .replace(/^'+|'+$/g, "")
        .trim()
        .slice(0, 31)
        .trim();
    return cleaned || fallback;
}
