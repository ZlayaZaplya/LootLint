# LootLint reference

[Quick start](../README.md) · [Windows / Русский](../START-RU.md)

## Installation

From the repository root, use Python 3.10 or newer. JSON works directly with `python lootlint.py`. To install the command in your active environment, run `python -m pip install .`. To include YAML, run the following instead.

```sh
python -m pip install ".[yaml]"
lootlint examples/good/items.json examples/good/tables.yaml --json
```

Use UTF-8 and the extensions `.json`, `.yaml` or `.yml`. Formats can be mixed. Quote YAML identifiers like `"on"` and `"001"` to keep them as strings. Each file must contain a non-empty array. Unknown fields are ignored, so check spelling on optional fields.

## Item catalog

```json
[
  {"id": "coin", "price": 1},
  {"id": "key"}
]
```

## Loot tables

```json
[
  {"id": "chest", "entries": [
    {"item": "coin", "weight": 4, "count": 10},
    {"item": "key", "weight": 1}
  ]}
]
```

For one weighted draw, weights 4 and 1 correspond to an 80% chance of ten coins and a 20% chance of one key. Weights need not add up to 100. The count affects the quantity of a reward, not its selection probability.

## Diagnostics

| Code | What to check |
| --- | --- |
| `INPUT` | Check file access, extension, syntax, duplicate mapping keys and YAML installation. |
| `LIST` | Supply a non-empty array at the top level of each file. |
| `OBJECT` | Use an object for each catalog item, table and reward. |
| `ID` | Provide a non-empty string ID with no surrounding whitespace. |
| `DUPLICATE` | Give every item and every table a unique ID within its own file. |
| `PRICE` | Omit price or use a finite number greater than or equal to zero. |
| `EMPTY` | Supply at least one reward in the entries array. |
| `REF` | Set item to a non-empty string without surrounding whitespace. |
| `UNKNOWN` | Match an existing catalog ID exactly, including case. |
| `WEIGHT` | Set a positive finite number for each weight. |
| `COUNT` | Use a positive integer or omit count for a single unit. |

## Automation

Run the command from the project root in a build step. A nonzero exit status lets the build catch errors before packaging.

```sh
python lootlint.py examples/good/items.json examples/good/tables.json --json
```

| Exit | Meaning |
| --- | --- |
| 0 | Validation passed. |
| 1 | Parsed data violates one or more rules. |
| 2 | Input could not be read or parsed, or the command was used incorrectly. |

The JSON report contains `version` and an `errors` array. Each error includes `code`, `path` and `message`. Paths use zero-based indices. Command-line usage errors go to stderr without a JSON report.

For the [renamed item example](../examples/renamed-items.json), the report is

```json
{
  "version": "0.4.0",
  "errors": [
    {
      "code": "UNKNOWN",
      "path": "tables[0].entries[1].item",
      "message": "item 'wrench' missing from catalog"
    }
  ]
}
```

## Analysis and simulation

```sh
python lootlint.py examples/good/items.json examples/good/tables.json --analyze
python lootlint.py examples/good/items.json examples/good/tables.json --simulate 100000 --seed 42 --json
```

- `--analyze` computes a distribution for each valid table without sampling.
- `--simulate N` includes analysis and makes N independent draws **per table**, with replacement. N must be a positive integer. Work grows with N and the number of tables.
- `--seed K` takes an integer and requires simulation. Keep the same input order, seed, Python and LootLint versions to repeat a run. One random stream is shared across tables.
- `--json` adds an `analysis` array only when a requested analysis succeeds. Validation alone keeps the original output shape.

Each draw selects exactly one entry. An entry's probability is its weight divided by the sum of weights. Its expected units per draw equal that probability times count. Repeated item IDs across reward entries are grouped in first-seen order, summing probabilities and expected units. Counts are applied after selection.

| Report field | Meaning |
| --- | --- |
| table | Table ID |
| expected_value | Sum of expected units times unit price over all items, per draw |
| missing_prices | Referenced IDs without a price |
| rewards | One row per distinct item with item, probability (0–1) and expected_units |
| draws, mean_value | Simulation size and sampled average value per draw |
| hits, units, frequency | Per item, draws won, total units awarded and hits divided by draws |

Simulation-only fields are absent in analytical mode. Missing prices make both monetary metrics unavailable for the affected table (`null` in JSON, `N/A` in text). A price of zero is valid. No opening cost is deducted. If a calculated result exceeds the supported floating-point range, the command returns `RANGE` and status 1. Nested tables, pity timers and multiple independent rolls per opening are not modeled.
