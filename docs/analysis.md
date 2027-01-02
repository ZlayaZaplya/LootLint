# Analysis · 1.1.0

Open docs/audit.html or the standalone HTML, run an audit and choose **Analysis**. This view keeps calculations local. The HTML bundle runs version history in a Web Worker when available. The source page and worker fallback run it on the main thread. Large reports can still block the UI. Split long histories when memory is limited.

## Read each result in context

* **Coverage** counts known values per metric in the current snapshot. Expand a label for missing IDs. Price, buy and sell refer to catalog entries. Table value covers reported tables plus invalid tables. Process margin covers modeled processes, flow covers modeled currencies with complete rates. Zero counts as known. A missing optional field need not be a defect. Unmodeled systems cannot be detected by counting fields. JSON contains coverage and Markdown shows counts.
* **First drop** uses the exact chance p of one or more units per opening, including nested rolls. With independent, identical openings, the probability by N is 1 − (1 − p)^N, the mean wait is 1/p openings, and the target requires ceil(log(1 − goal)/log(1 − p)) openings for 0 < p < 1. The time estimate assumes a constant duration for every opening. A zero chance has no finite wait. A dash means unavailable or outside the numeric range. A missing table has no comparison. Pity systems, changing rates, player behavior and inventory limits are outside this model.
* **Graph** starts at a table, item, recipe or process. Follow a clickable node to focus on downstream connections. Up to 60 directed links per view. A cycle is not a guaranteed profit. Inputs can be jointly required. The graph shows structural links, including alternatives, not quantities, cash flows or proof of cause.
* **History** accepts 2–30 LootLint JSON snapshots, 20 MB total. The initial numeric filename preview is a suggestion. Verify oldest first. Use arrows, picker order (browser dependent) or filename order. Every change recomputes the result. Save order downloads only the ordered names. After reopening, select the snapshots again and load order.json. Names must match exactly once each. No content, hash or threshold is restored. CLI uses argument order. Adjacent and cumulative comparisons both use the same audit engine. Counts cover flagged metric rows, not unique objects. Expand a row to see the first 40 changes per comparison. Save history separately before rerunning the main audit. Unpriced changes can be omitted and IDs must be stable. Added and removed table IDs are listed separately. No interpolation or assumed equivalence of renamed IDs.

Run from the source folder with Node 22 or later:

```sh
node history.cjs examples/history/1.json examples/history/2.json examples/history/10.json
node tools/scale.cjs
```

The example goes from 100 to 112 to 125. At a 20% threshold only the last cumulative comparison triggers. LOOTLINT_HISTORY_THRESHOLD overrides 20 for the history CLI.

## Engine exports

See [adapters](../adapters/README.md). Engine scripts provide a small reference schema for weighted tables. For other mechanics, use the native snapshot schema.


## 1.1.0 limits and migration

Wizard files up to 5 MB each, 50,000 rows, 150 columns. Rename headers differing only by case, ASCII spaces, underscore, dot or hyphen. Use UTF-8. Keep exact IDs as strings. CSV parsing allows one million cells per file including headers. JSON container depth up to 256. Decimal fractions that round to a nonzero integer are rejected by the wizard and JSON reader. Arithmetic still uses binary floating point. Missing amounts remain unknown where the metric requires them.

Node tools/input.cjs accepts regular files up to 100 MB and at most 10,000 files per input group. History uses a separate 20 MB total and 250,000 compared metric rows. The shared audit permits 25 million uncached uniform-range terms per snapshot. Split large histories with an overlapping endpoint for adjacent checks. For cumulative comparisons use the original baseline. Never split a weighted pool to fit a limit. Limits are decimal and do not guarantee a maximum heap size or wall time.
