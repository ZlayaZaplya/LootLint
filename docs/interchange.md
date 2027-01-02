# Universal JSON/CSV interchange (0.8 milestone)

A portable format for any game or engine that can export tables. No heuristic field guessing and no claim that proprietary engine assets are automatically understood. Export the explicit schema below or use the existing [Cataclysm native subset](cataclysm.md).

Open the local audit page, select **Split JSON / CSV**, and choose the matching files. The converter merges them into one validated LootLint project. Also available in terminal:

```sh
node import-project.cjs examples/interchange/items.csv examples/interchange/tables.csv > project.json
node audit.cjs project.json
```

Supported names (case-insensitive basename):
- **project.json**: complete LootLint project; must be alone.
- **items.json** or **items.csv**: exactly one.
- **tables.json** or **tables.csv**: exactly one for ordinary projects. Omit both in [economy-only mode](field.md) with `{"economy_only":true}` in config.json.
- Optional recipes.json, economy.json, policies.json; config.json can contain economy_only, roots, targets, economy, policies, recipes, if not already provided elsewhere.

The JSON files contain arrays for items/tables/recipes and objects for economy/policies/config.

## CSV

UTF-8, comma delimiter, decimal dot, RFC-style double quotes (escaped by doubling), LF or CRLF and optional BOM. Headers must match the declared names. Empty cells mean omitted values. IDs are case-sensitive; use quoted strings when IDs contain commas. No formulas are evaluated.

**items.csv:** required id; optional price,buy,sell.

**tables.csv:** one entry per row; required table_id. Optional columns:
- mode: distribution (default) or collection. Set once or consistently on repeated rows.
- Either item or table: a leaf ID or reference to another table.
- weight: positive relative numeric weight, for distribution only.
- probability: independent absolute fraction 0–1, for collection only (0.25 = 25%).
- count: fixed positive integer; or both count_min,count_max for uniform inclusive range.
- cost: opening cost; repeated values must agree.
- root: true/false if declaring root selection. Values for a repeated table must agree and at least one root must be selected. Alternatively define roots in config.json.
- To represent an explicitly empty table, supply mode and no entry fields on one metadata-only row.

The converter rejects unknown columns, duplicate filenames, missing fields, malformed quotes, mixed quantity encodings, conflicting metadata and ambiguous roots. The audit validates actual references and probabilities. For CI, use format interchange with a directory containing these exact files (one directory per snapshot); keep report output outside the input directory.

## Engine export guidance
Keep a stable ID for each item/table and explicit selection semantics. Export dynamic or engine-specific reward modifiers only after resolving them into supported deterministic/weighted/collection rules. If a feature cannot be represented faithfully, do not flatten it into a misleading weighted table. A future adapter can implement its actual semantics.
