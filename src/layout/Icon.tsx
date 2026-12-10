/** Line icons from the design mockup, drawn on a 20x20 grid. */
const PATHS = {
    play: '<path d="M6 4l10 6-10 6z"/>',
    stop: '<rect x="5" y="5" width="10" height="10"/>',
    format: '<path d="M3 5h14M3 10h9M3 15h12"/>',
    comment: '<path d="M3 5h9M3 10h14M3 15h7M15 3l-3 5"/>',
    uncomment: '<path d="M3 5h9M3 10h14M3 15h7M14 3l4 4M18 3l-4 4"/>',
    replace: '<path d="M4 7a5 5 0 0 1 9-2M13 2v3h-3M16 13a5 5 0 0 1-9 2M7 18v-3h3"/>',
    palette: '<path d="M3 5h14v10H3zM6 8.5l2 1.5-2 1.5M10 12h4"/>',
    save: '<path d="M4 4h10l2 2v10H4zM7 4v4h6V4M7 16v-5h6v5"/>',
    excel: '<path d="M4 3h8l4 4v10H4zM12 3v4h4M7.5 10l4 5M11.5 10l-4 5"/>',
    import: '<path d="M10 12V3M6 7l4-4 4 4M4 16h12"/>',
    builder: '<path d="M3 4h6v5H3zM11 4h6v5h-6zM3 11h6v5H3zM11 11h6v5h-6z"/>',
    code: '<path d="M7 6l-4 4 4 4M13 6l4 4-4 4"/>',
    model: '<path d="M2 4h6v4H2zM12 3h6v4h-6zM12 13h6v4h-6zM8 6h2v9h2M10 5h2"/>',
    table: '<path d="M3 4h14v12H3zM3 8h14M8 8v8"/>',
    calc: '<path d="M5 3h10v14H5zM7.5 6h5"/><path stroke-width="1.8" d="M7.6 10h.01M10 10h.01M12.4 10h.01M7.6 13.5h.01M10 13.5h.01M12.4 13.5h.01"/>',
    sigma: '<path d="M14 5H6l4.5 5L6 15h8"/>',
    none: "",
    search: '<circle cx="9" cy="9" r="5"/><path d="M13 13l4 4"/>',
    chevD: '<path d="M5 8l5 5 5-5"/>',
    chevU: '<path d="M5 12l5-5 5 5"/>',
    chevR: '<path d="M8 5l5 5-5 5"/>',
    chevL: '<path d="M12 5l-5 5 5 5"/>',
    chevRR: '<path d="M5 5l5 5-5 5M10 5l5 5-5 5"/>',
    chevLL: '<path d="M15 5l-5 5 5 5M10 5l-5 5 5 5"/>',
    chevDD: '<path d="M5 5l5 5 5-5M5 10l5 5 5-5"/>',
    chevUU: '<path d="M5 10l5-5 5 5M5 15l5-5 5 5"/>',
    folder: '<path d="M3 5h5l2 2h7v9H3z"/>',
    history: '<circle cx="10" cy="10" r="7"/><path d="M10 6v4l3 2"/>',
    timer: '<circle cx="10" cy="11" r="6"/><path d="M10 8v3M8 2h4"/>',
    copy: '<path d="M7 7h9v9H7zM4 13V4h9"/>',
    cube: '<path d="M10 2l7 4v8l-7 4-7-4V6zM3 6l7 4 7-4M10 10v8"/>',
    filter: '<path d="M3 4h14l-5 6v5l-4 2v-7z"/>',
    sort: '<path d="M6 4v12M3 13l3 3 3-3M14 16V4M11 7l3-3 3 3"/>',
    plus: '<path d="M10 4v12M4 10h12"/>',
    pencil: '<path d="M4 16l1-4 8-8 3 3-8 8zM12 5l3 3"/>',
    grip: '<path stroke-width="2.2" d="M7 5h.01M13 5h.01M7 10h.01M13 10h.01M7 15h.01M13 15h.01"/>',
    lock: '<path d="M5 9h10v8H5zM7 9V6a3 3 0 0 1 6 0v3"/>',
    more: '<path stroke-width="2.2" d="M5 10h.01M10 10h.01M15 10h.01"/>',
    check: '<path d="M4 10l4 4 8-8"/>',
    close: '<path d="M5 5l10 10M15 5L5 15"/>',
    info: '<circle cx="10" cy="10" r="7"/><path d="M10 9v5M10 6v.5"/>',
    link: '<path d="M8 12l4-4M6 10l-2 2a3 3 0 0 0 4 4l2-2M14 10l2-2a3 3 0 0 0-4-4l-2 2"/>',
    warn: '<path d="M10 3l8 14H2zM10 8v4M10 14.5v.5"/>',
    refresh: '<path d="M16 10a6 6 0 1 1-2-4.5M16 3v3.5h-3.5"/>',
    arrU: '<path d="M10 15V5M6 9l4-4 4 4"/>',
    arrD: '<path d="M10 5v10M6 11l4 4 4-4"/>',
    vcol: '<path d="M4 16V9h3v7zM9 16V4h3v12zM14 16v-5h3v5z"/>',
    vbar: '<path d="M4 4h8v3H4zM4 9h12v3H4zM4 14h5v3H4z"/>',
    vline: '<path d="M3 15l4-5 4 3 6-8"/>',
    vstack: '<path d="M4 16V9h3v7zM9 16V4h3v12zM14 16v-5h3v5zM4 12.5h3M9 9h3M14 13.5h3"/>',
    vstackbar: '<path d="M4 4h8v3H4zM4 9h12v3H4zM4 14h5v3H4zM8 4v3M10 9v3M6.5 14v3"/>',
    bolt: '<path d="M11 2L4 11h5l-1 7 7-9h-5z"/>',
} as const;

export type IconName = keyof typeof PATHS;

interface IconProps {
    name: IconName;
    size?: number;
    className?: string;
    title?: string;
}

export function Icon({ name, size, className, title }: IconProps) {
    return (
        <i data-ic={name} className={className} title={title} style={size ? { width: size, height: size } : undefined} aria-hidden={title ? undefined : true}>
            {/* The markup is a compile-time constant from PATHS, never user input. */}
            <svg viewBox="0 0 20 20" dangerouslySetInnerHTML={{ __html: PATHS[name] }} />
        </i>
    );
}
