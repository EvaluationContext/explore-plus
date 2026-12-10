/**
 * The part of `current` that has to change to turn it into `next`: everything between the text they share
 * at the start and at the end. Offsets are into `current`.
 */
export function changedSpan(current: string, next: string): { start: number; end: number; text: string } {
    const limit = Math.min(current.length, next.length);
    let start = 0;
    while (start < limit && current[start] === next[start]) start++;
    let end = current.length;
    let nextEnd = next.length;
    while (end > start && nextEnd > start && current[end - 1] === next[nextEnd - 1]) {
        end--;
        nextEnd--;
    }
    return { start, end, text: next.slice(start, nextEnd) };
}
