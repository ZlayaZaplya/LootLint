# Economy audit · 0.4.0

[Open Economy Audit](https://zlayazaplya.github.io/LootLint/audit.html) · [Before](../examples/audit/before.json) · [After](../examples/audit/after.json)

Start with the included snapshots. The rare table's weight changes from 1 to 3 against a common weight of 3. A ring is half of the rare table, so its effective chance rises from 12.5% to 25%. The ring's sale price also rises, creating a trade opportunity.

## Use your own project

In the simulator, use **Save project** to get one JSON file with items and tables. In the audit, load your current project on the right. The sample baseline clears automatically when you import a current file first. Add the previous project on the left for a comparison. You can also expand either JSON editor and paste data. Clear the baseline when pasting a single snapshot. Choose **Run audit** and download the report.

For offline use keep audit.html and audit.js in the same folder. The browser accepts one UTF-8 JSON file up to 2 MB per slot. The flat simulator and Python validator cannot edit or analyze nested projects. Edit those in the audit or your own editor. JSON.parse uses the last occurrence of a repeated object key.

## Schema

Use non-empty arrays of items and tables with unique string IDs. All amounts use a single currency. Unknown fields are ignored.

| Field | Interpretation |
| --- | --- |
| items[].price | Optional unit valuation used for expected value |
| items[].buy, items[].sell | Optional purchase and resale prices per unit, including applicable fees |
| tables[].cost | Optional cost to open the table directly |
| tables[].entries | Positive relative weight and exactly one of item or table. Item count defaults to 1 and must be a positive integer. A table reference triggers one free nested draw. |
| roots | Optional non-empty array of starting table IDs. Defaults to all tables. Used only for NO_DROP. |
| recipes | Optional array. Each recipe has an id, a non-empty inputs object mapping item IDs to positive integer counts, one output item ID and an optional nonnegative fee. One execution produces exactly one unit. |

Each opening follows one weighted path to a terminal item. Multiply conditional probabilities along the path and add all paths to the same item. Count affects quantities only. Mean draws to first hit is 1 divided by the drop probability for independent draws. Cycles invalidate every table that depends on them, even if a random walk could exit. Nesting is limited to 256 active levels. Missing prices leave affected monetary fields null. An invalid ID or unsupported input stops the audit with a field path.

## Reading the report

- **CYCLE** shows the recursive path and affected snapshot. No distribution is estimated for an invalid table.
- **TRADE_GAIN** compares resale to the cheapest known purchase or recipe chain, including fees. Costs propagate from priced sources until no cheaper recipe is found. Unknown costs are never free. The example uses four ore at 3, two smelting fees at 1 and one forging fee at 1. Selling for 24 yields 9 per ring.
- **POSITIVE_RETURN** measures expected resale minus direct opening cost. A positive mean can include losing draws.
- **NO_DROP** means an item cannot drop from the stated roots. It may still be purchased or crafted. The check is skipped if a root depends on a cycle.
- **SHIFT** compares matching IDs. The signed change is (after − before) / |before|. The threshold is inclusive and defaults to 20%. Changes from zero are flagged with a null percentage. Missing values are excluded. New and removed tables are reported separately. Use the changes array for all measurable differences, including those below threshold.

Trade checks assume repeatable transactions with no stock, capital, time or inventory limits. They do not model multiple outputs, random recipes, currencies, guaranteed drops or transformations of a starting inventory without a purchase path. A gain warrants review and does not prove a game bug. Calculations use JavaScript floating-point numbers. Use realistic quantities and avoid extreme weight ratios.

## Automation

Run from the repository root with Node.js 22+. No packages are required.

```sh
node audit.cjs examples/audit/after.json examples/audit/before.json --threshold 20 > report.json
node audit.cjs examples/audit/after.json --fail-on-warning
node --test test_audit.cjs test_web.cjs
```

The current snapshot comes first on the command line. The second input is optional. Exit 0 means the configured checks passed, 1 means a cycle or a warning in strict mode, and 2 means invalid input. The second example intentionally exits 1. Information notices alone do not fail strict mode.
