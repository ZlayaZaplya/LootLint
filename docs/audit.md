# Economy audit · 1.1.0

[Open Economy Audit](audit.html) · [Before](../examples/audit/before.json) · [After](../examples/audit/after.json)

Start with the included snapshots. The rare table's weight changes from 1 to 3 against a common weight of 3. A ring is half of the rare table, so its effective chance rises from 12.5% to 25%. The ring's sale price also rises, creating a trade opportunity.

## Use your own project

In the simulator, use **Save project** to get one JSON file with items and tables. In the audit, load your current project on the right. The sample baseline clears automatically when you import a current file first. Add the previous project on the left for a comparison. You can also expand either JSON editor and paste data. Clear the baseline when pasting a single snapshot. Choose **Run audit** and download the report.

For offline use keep the entire docs folder together (all companion JS files are required). Select Split JSON / CSV for [generic interchange data](interchange.md), or select Cataclysm: Bright Nights to import one or more native group JSON files (up to 100 files and 10 MB total), then enter comma-separated root IDs and optional target sets. See [Cataclysm import](cataclysm.md). The ordinary LootLint mode accepts one UTF-8 JSON file up to 2 MB per slot. The flat simulator and Python validator cannot edit or analyze nested projects. Edit those in the audit or your own editor. Duplicate gameplay keys are rejected. Repeated // annotations are allowed.

## Schema

Use arrays of items and tables with unique string IDs. By default at least one table is required. See [economy-only mode](field.md) for projects without loot tables. All amounts use a single currency. Legacy top-level and table fields retain compatibility; new economy/policy and interchange schemas reject unknown configuration fields.

| Field | Interpretation |
| --- | --- |
| items[].price | Optional unit valuation used for expected value |
| items[].buy, items[].sell | Optional purchase and resale prices per unit, including applicable fees |
| tables[].cost | Optional cost to open the table directly |
| tables[].mode | Optional `distribution` (default/legacy weighted pick-one) or `collection` (independent entry checks). |
| tables[].entries | Exactly one of item or table. Distribution uses positive `weight`; collection uses `probability` as a fraction from 0 to 1. Do not mix the fields. Explicit-mode tables may be empty. |
| entries[].count | Defaults to 1. Positive integer or inclusive integer range `[min,max]` with 0 ≤ min ≤ max; max−min ≤ 10,000. For items, quantity; for table references, independent repeated child draws after one parent gate. |
| targets | Optional array of `{ "id": "set_name", "items": ["id1", "id2"] }`. For each set, report the probability of at least one member and expected total units. A set is compared across snapshots only when membership is identical. |
| tables[].internal | Optional true for generated implementation-only tables, resolved but omitted from public report rows. |
| roots | Optional non-empty array of starting table IDs. Defaults to all tables. Used only for NO_DROP. |
| economy | Optional deterministic process, currency, reachability and bounded cycle model; see [economy](economy.md). |
| policies | Optional explicit [balance constraints](policies.md); can also be supplied through --policy. |
| recipes | Optional array. Each recipe has an id, a non-empty inputs object mapping item IDs to positive integer counts, one output item ID and an optional nonnegative fee. One execution produces exactly one unit. |

Distribution branches are mutually exclusive, so probabilities for one target add across branches. Collection entries are independent: the chance of at least one hit combines as 1 − ∏(1 − p). A repeated group draw uses 1 − (1 − p)^n; for a range of counts, the engine averages this value over the inclusive uniform range. A parent gate is multiplied **once**, not once per child roll. Expected units always add linearly. Mean draws to first hit is 1 divided by the at-least-one probability for independent openings. Zero-probability targets have no finite mean. Cycles invalidate every table that depends on them, even if a random walk could exit. Nesting is limited to 256 active levels. Missing prices leave affected monetary fields null. An invalid ID or unsupported input stops the audit with a field path.

## Reading the report

- **CYCLE** shows the recursive path and affected snapshot. No distribution is estimated for an invalid table.
- **TRADE_GAIN** compares resale to the cheapest known purchase or recipe chain, including fees. Costs propagate from priced sources until no cheaper recipe is found. Unknown costs are never free. The example uses four ore at 3, two smelting fees at 1 and one forging fee at 1. Selling for 24 yields 9 per ring.
- **POSITIVE_RETURN** measures expected resale minus direct opening cost. A positive mean can include losing draws.
- **NO_DROP** means an item cannot drop from the stated roots. It may still be purchased or crafted. The check is skipped if a root depends on a cycle.
- **SHIFT** compares matching IDs. The signed change is (after − before) / |before|. The threshold is inclusive and defaults to 20%. Changes from zero are flagged with a null percentage. Missing values are excluded. New and removed tables are reported separately. Use the changes array for all measurable differences, including those below threshold.

Trade checks assume repeatable transactions with no stock, capital, time or inventory limits. They do not model multiple recipe outputs, random recipes, multiple currencies, stock constraints or transformations of a starting inventory without a purchase path. A gain warrants review and does not prove a game bug. Calculations use JavaScript floating-point numbers. Use realistic quantities and avoid extreme weight ratios.

## Automation

Run from the repository root with Node.js 22+. No packages are required.

```sh
node audit.cjs examples/audit/after.json examples/audit/before.json --threshold 20 > report.json
node audit.cjs examples/audit/after.json --fail-on-warning
node --test test_audit.cjs test_web.cjs test_cataclysm.cjs test_audit_ui.cjs test_ci.cjs test_probabilities.cjs test_deep.cjs test_interchange.cjs
```

The current snapshot comes first on the command line. The second input is optional. Exit 0 means the configured checks passed, 1 means a cycle or a warning in strict mode, and 2 means invalid input. The second example intentionally exits 1. Information notices alone do not fail strict mode.

Use the [GitHub Action](ci.md) for automatic summaries and downloadable full reports.

Use the **Impact demo** and [dependency analysis](impact.md) for hidden side effects. Additional reports include acquisition-cost changes, repeatable positive-cycle witnesses, modeled currency flows, structural reachability and explicit policy outcomes.

## 1.8.2 validation and migration

Legacy recipes represent one deterministic output per repeatable execution. Migrate one-off or multi-output actions to economy.processes with explicit inputs, outputs and repeatable. Unsupported recipe fields such as output_count now stop import. Flat simulation and the Python CLI reject independent and nested roll fields. Use audit.cjs for these.

Missing valuations are not numeric shifts. Inspect coverage and comparable=false. Set explicit minimum/maximum rules when a missing value must block a build. A disappeared gain may be uncertain when its valuation is missing. A known zero price can establish that the gain is gone. A rule referencing a missing item is unverifiable. A catalog item absent from a valid pool has probability zero.

History JSON keeps group identifiers under target_set and individual identifiers under item. Keep version filenames unique. Input IDs should be strings without surrounding whitespace. Empty physical CSV lines are ignored. A delimiter-only record must be corrected. Use ordinary units and finite representable numbers. Arithmetic still uses IEEE 754 in the JavaScript engine.
