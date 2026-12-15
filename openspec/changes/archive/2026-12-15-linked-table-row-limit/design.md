# Design

## Context

- A query has a row limit, 1,000 unless the viewer changes it, kept with the query.
- When a builder query is run, the app sends it wrapped in `TOPN`, ordered as the query is sorted, so the model stops at the limit. That text was only ever sent. The editor, saved queries, Recent runs and the Linked table held the query without it.
- A hand-written query cannot be wrapped safely, so it is sent as written and cut in the app.
- Open from Excel decides whether a query attaches to the builder by reading its DAX against the model's metadata.

## Goals / Non-Goals

**Goals:**
- A Linked table of a builder query asks the model for no more rows than the results grid shows.
- The round trip through Excel still restores the builder.

**Non-Goals:**
- A limit on a hand-written query.
- A separate limit for Excel. The viewer raises the query's limit before exporting.

## Decisions

1. **The Linked table holds the text the app sends.** The export uses the same rewrite as a run, with the query's own row limit. The table in Excel then holds what the grid holds, ties with the last row included. Alternative considered: a fixed cap of 500,000 rows, as Excel's Power BI pane uses. Rejected by the owner: the limit the viewer sees and sets is the one that should travel.
2. **Only the builder's form is limited.** A query that is not in the builder's form, or whose model's metadata has not loaded, is exported as it is written.
3. **The limited form is read back.** Open from Excel recognises a builder query inside `TOPN` and opens the builder query with the limit as the tab's row limit. It is recognised the way a builder query is: generating the limited text again from what was read must give the text back. A query someone wrote around `TOPN` by hand in another form, or changed in Excel so that it no longer matches, opens as DAX only, as any hand-written query does. One written by hand in exactly the export's form is read as an exported builder query is: it opens attached to the builder, with its number as the row limit in place of the limit the tab had. The owner saw this in Excel and chose to keep it and say so in the docs, since the rows are the same.
4. **The limit is read only when a file is opened.** Text pasted or typed into the editor is never unwrapped, so a hand-written `TOPN` stays what the viewer wrote.

## Risks / Trade-offs

- Excel shows no sign that a table stopped at the limit. The docs say that it does and how to raise it.
- A column removed from the limited query in Excel leaves text that is not the builder's limited form unless the `TOPN` ordering is kept consistent, so it opens as DAX only.
