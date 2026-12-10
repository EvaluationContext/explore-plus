import { useEffect, useRef, useState } from "react";
import type { EmbedOptions, VisualizationSpec } from "vega-embed";

type EmbedModule = typeof import("vega-embed");
let embedModule: Promise<EmbedModule> | undefined;

/** Vega is large, so it is fetched the first time a chart is shown. A failed fetch is retried next time. */
function loadEmbed(): Promise<EmbedModule> {
    embedModule ??= import("vega-embed").catch((error: unknown) => {
        embedModule = undefined;
        throw error;
    });
    return embedModule;
}

/** The colour of gridlines in Power BI's Fluent 2 base theme. */
const GRIDLINE = "#f0f0f0";

/**
 * Chart styling after the base theme Power BI gives a new report (Fluent2-CY26SU11): no axis lines, ticks or axis
 * titles, solid pale gridlines for the values only, slim bars with a gap between the parts of a stack, smooth lines
 * three pixels thick, the legend along the bottom with round markers and no title, and the chart's title at the top
 * left. That theme sizes its text for a report page; here the same text is at the app's own size, which is smaller.
 * The text sizes match the rules results.css applies to the SVG, so the layout is measured as it is drawn.
 */
function embedOptions(host: HTMLElement): EmbedOptions {
    const style = getComputedStyle(host);
    const token = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
    const text = token("--xp-fg2", "#616161");
    const labels = { labelFontSize: 12, labelColor: text } as const;
    // A legend along the bottom does not wrap by itself, so it is given as many columns as fit, and two rows of them at most.
    const legendColumns = Math.max(1, Math.floor(host.clientWidth / 150));
    return {
        actions: false,
        renderer: "svg",
        config: {
            background: "transparent",
            font: style.fontFamily,
            padding: { left: 8, right: 16, top: 8, bottom: 8 },
            view: { stroke: null },
            axis: { ...labels, domain: false, ticks: false, grid: false, labelPadding: 8, labelLimit: 140 },
            axisQuantitative: { grid: true, gridColor: GRIDLINE, tickCount: 5 },
            axisX: { labelAngle: 0, labelOverlap: true },
            // Half of each category's width is bar, and the bars of a cluster stand a little apart.
            scale: { bandPaddingInner: 0.5, bandPaddingOuter: 0.25, bandWithNestedOffsetPaddingInner: 0.4, offsetBandPaddingInner: 0.1 },
            // The parts of a stack are two pixels apart: one pixel of the background around each.
            bar: { stroke: token("--xp-surface", "#ffffff"), strokeWidth: 2 },
            line: { strokeWidth: 3, strokeCap: "round", strokeJoin: "round", interpolate: "monotone" },
            legend: { ...labels, orient: "bottom", direction: "horizontal", symbolType: "circle", symbolSize: 70, symbolStrokeColor: "transparent", labelLimit: 120, columns: legendColumns, symbolLimit: legendColumns * 2 },
            title: { anchor: "start", fontSize: 15, fontWeight: 600, color: token("--xp-fg", "#242424"), offset: 12 },
        },
    };
}

interface VegaChartProps {
    /** A Vega-Lite spec sized to its container. A new object draws a new chart, so memoise it. */
    spec: object;
    label: string;
    /** What is plotted, exposed on the element so the chart's data can be checked without reading the drawing. */
    categories: readonly unknown[];
    series: readonly unknown[];
}

export function VegaChart({ spec, label, categories, series }: VegaChartProps) {
    const hostRef = useRef<HTMLDivElement>(null);
    const [drawn, setDrawn] = useState<object | null>(null);
    const [failure, setFailure] = useState<{ spec: object; message: string } | null>(null);

    useEffect(() => {
        const host = hostRef.current;
        if (!host) return;
        let disposed = false;
        let dispose = () => {};

        // Each spec draws into its own layer, hidden until it is ready, so the chart it
        // replaces stays on screen meanwhile and two draws never share an element.
        const layer = document.createElement("div");
        layer.className = "xp-res-chart-layer";
        layer.style.visibility = "hidden";
        host.appendChild(layer);

        loadEmbed()
            .then((module) => (disposed ? null : module.default(layer, spec as VisualizationSpec, embedOptions(host))))
            .then((embedded) => {
                if (!embedded) return;
                if (disposed) {
                    embedded.finalize();
                    return;
                }
                // Vega-Lite only re-reads the container size when the window resizes; the pane also changes size when the grid is hidden.
                const observer = new ResizeObserver(() => {
                    if (host.clientWidth > 0 && host.clientHeight > 0) void embedded.view.width(host.clientWidth).height(host.clientHeight).runAsync();
                });
                observer.observe(host);
                dispose = () => {
                    observer.disconnect();
                    embedded.finalize();
                };
                host.replaceChildren(layer);
                layer.style.visibility = "";
                setDrawn(spec);
            })
            .catch((error: unknown) => {
                if (disposed) return;
                // Leave nothing stale under the error message.
                host.replaceChildren();
                setFailure({ spec, message: error instanceof Error ? error.message : String(error) });
            });

        return () => {
            disposed = true;
            dispose();
            // A layer that never became the chart is dropped; the drawn one stays until its replacement is ready.
            if (layer.style.visibility === "hidden") layer.remove();
        };
    }, [spec]);

    const failed = failure?.spec === spec;
    return (
        <div className="xp-res-chart-frame">
            <div
                ref={hostRef}
                className="xp-res-chart"
                role="img"
                aria-label={label}
                data-testid="result-chart"
                data-rendered={drawn === spec}
                data-categories={JSON.stringify(categories)}
                data-series={JSON.stringify(series)}
            />
            {failed && <div className="xp-res-viz-note" role="alert">The chart could not be drawn. {failure.message}</div>}
            {!failed && drawn === null && <div className="xp-res-viz-note">Loading the chart…</div>}
        </div>
    );
}
