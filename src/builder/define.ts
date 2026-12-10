import type { ModelMeasure, ModelMetadata } from "@/model/types";
import { formatMeasure, INDENT } from "./generate";
import { findMeasureRefs, resolveDependencies, type MeasureLookup } from "./references";
import { isKeyword, isSignificant, tokenize, unquote } from "./tokenizer";
import type { BuilderState, QueryMeasure } from "./types";

export function findModelMeasure(metadata: ModelMetadata, name: string): ModelMeasure | undefined {
    for (const table of metadata.tables) {
        const measure = table.measures.find((m) => m.name === name);
        if (measure) return measure;
    }
    return undefined;
}

/** The names of every measure a query can refer to: the model's and the query's own. */
function allMeasureNames(state: BuilderState, metadata: ModelMetadata): Set<string> {
    const names = new Set(state.measures.map((m) => m.name));
    for (const table of metadata.tables) for (const measure of table.measures) names.add(measure.name);
    return names;
}

/** Resolves a measure as the query would: its own definition first, then the model's. */
function measureLookup(state: BuilderState, metadata: ModelMetadata): MeasureLookup {
    return (name) => {
        const defined = state.measures.find((m) => m.name === name);
        if (defined) return { table: defined.table, expression: defined.expression };
        const measure = findModelMeasure(metadata, name);
        return measure?.expression?.trim() ? { table: measure.table, expression: measure.expression } : undefined;
    };
}

/** The model measure as an unchanged query definition. Throws when the model has no such measure or withholds its expression. */
function modelDefinition(metadata: ModelMetadata, name: string): QueryMeasure {
    const measure = findModelMeasure(metadata, name);
    if (!measure) throw new Error(`Measure [${name}] does not exist in the model.`);
    if (!measure.expression?.trim()) throw new Error(`The definition of measure [${name}] is not available from the model.`);
    return { table: measure.table, name, expression: measure.expression, kind: "dependency" };
}

function queryDefinition(state: BuilderState, name: string): QueryMeasure | undefined {
    return state.measures.find((m) => m.name === name);
}

/** Define Measure: adds the model measure's own expression to the query. No change if the query already defines it. */
export function defineMeasure(state: BuilderState, metadata: ModelMetadata, name: string): BuilderState {
    if (queryDefinition(state, name)) return state;
    return { ...state, measures: [...state.measures, modelDefinition(metadata, name)] };
}

/** Define Dependent Measures: defines the measure and every measure it depends on. Existing definitions are left alone. */
export function defineDependentMeasures(state: BuilderState, metadata: ModelMetadata, name: string): BuilderState {
    const names = allMeasureNames(state, metadata);
    if (!names.has(name)) throw new Error(`Measure [${name}] does not exist in the model.`);
    const added = resolveDependencies(name, measureLookup(state, metadata), names)
        .filter((dependency) => !queryDefinition(state, dependency))
        .map((dependency) => modelDefinition(metadata, dependency));
    return added.length > 0 ? { ...state, measures: [...state.measures, ...added] } : state;
}

/**
 * Measures that each refer to the next one twice double the text at every level, so a model can
 * describe an expansion far larger than any query. Expansion stops at this many characters.
 */
const MAX_EXPANDED_LENGTH = 200_000;

function expand(expression: string, lookup: MeasureLookup, measureNames: ReadonlySet<string>, path: readonly string[]): string {
    let expanded = "";
    let position = 0;
    for (const ref of findMeasureRefs(expression, measureNames)) {
        if (path.includes(ref.name)) throw new Error(`Cannot expand measure [${ref.name}]: it refers to itself, directly or through other measures.`);
        const definition = lookup(ref.name);
        if (!definition) throw new Error(`Cannot expand measure [${ref.name}]: its definition is not available.`);
        const inner = expand(definition.expression.trim(), lookup, measureNames, [...path, ref.name]);
        // A line comment at the end of the inlined expression would otherwise comment out the closing bracket.
        const close = tokenize(inner).at(-1)?.kind === "lineComment" ? "\n)" : " )";
        expanded += `${expression.slice(position, ref.start)}CALCULATE ( ${inner}${close}`;
        if (expanded.length > MAX_EXPANDED_LENGTH) throw new Error(`Cannot expand measure [${ref.name}]: the expanded expression is too long.`);
        position = ref.end;
    }
    return expanded + expression.slice(position);
}

/**
 * Writes every measure reference out as `CALCULATE ( <its expression> )`, recursively. The CALCULATE
 * keeps the context transition a measure reference performs, so results inside iterators do not change.
 * Throws when a referenced measure has no expression available, refers back to itself, or expands to too much text.
 */
export function expandExpression(expression: string, lookup: MeasureLookup, measureNames: ReadonlySet<string>): string {
    return expand(expression, lookup, measureNames, []);
}

/**
 * Define and Expand Measure: defines the measure with the measures it refers to written out inside
 * its expression. Replaces the query's definition of it, if there is one.
 */
export function defineAndExpandMeasure(state: BuilderState, metadata: ModelMetadata, name: string): BuilderState {
    const existing = queryDefinition(state, name);
    const source = existing ?? modelDefinition(metadata, name);
    const expression = expand(source.expression, measureLookup(state, metadata), allMeasureNames(state, metadata), [name]);
    // A measure the model does not have is not overriding anything, however it is written.
    const expanded: QueryMeasure = { table: source.table, name, expression, kind: findModelMeasure(metadata, name) ? "override" : "new" };
    const measures = existing ? state.measures.map((m) => (m === existing ? expanded : m)) : [...state.measures, expanded];
    return { ...state, measures };
}

/**
 * Adds MEASURE definitions to hand-written DAX: after the DEFINE keyword when the query starts
 * with one, otherwise in a new DEFINE block above it. Measures the text already defines are skipped,
 * because defining a measure twice is an error.
 */
export function insertDefinitions(dax: string, measures: readonly QueryMeasure[]): string {
    const tokens = tokenize(dax).filter(isSignificant);
    const defined = new Set<string>();
    tokens.forEach((token, index) => {
        const table = tokens[index + 1];
        const name = tokens[index + 2];
        if (!isKeyword(token, "MEASURE") || name?.kind !== "bracketed") return;
        if (table.kind === "identifier" || table.kind === "quotedName") defined.add(unquote(name) ?? "");
    });

    const added = measures.filter((m, index) => !defined.has(m.name) && measures.findIndex((other) => other.name === m.name) === index);
    if (added.length === 0) return dax;
    const definitions = added.map(formatMeasure).join("\n");

    const first = tokens[0];
    if (!isKeyword(first, "DEFINE")) return `DEFINE\n${definitions}\n\n${dax}`;

    const afterDefine = first.start + first.text.length;
    const rest = dax.slice(afterDefine);
    // Whatever shares the DEFINE line moves below the new definitions, so it is not run into the end of the last one.
    const below = /^[ \t]*(?:\r?\n|$)/.test(rest) ? rest : `\n${INDENT}${rest.trimStart()}`;
    return `${dax.slice(0, afterDefine)}\n${definitions}${below}`;
}
