# LootLint

[Запуск на Windows (русский)](START-RU.md)

Catch broken rewards before they reach players. LootLint checks two local files, an item catalog and a collection of weighted loot tables. No account, network service or game engine required.

## Try it in 30 seconds

From this directory, with Python 3.10+ (Windows users can substitute `py` for `python`):

```sh
python lootlint.py examples/broken/items.json examples/broken/tables.json
python lootlint.py examples/good/items.json examples/good/tables.json
```

The first run deliberately fails with five diagnostics. For example,
`UNKNOWN tables[0].entries[1].item: item 'wrench' missing from catalog`
means the second reward in the first table refers to a missing item. Compare the two catalogs before deleting the reward. Here the second item was accidentally assigned the same ID as the first.

## Use your data

Supply two UTF-8 arrays in this order. Match the field names below or export from your engine into this format. Extra fields are ignored.

**items.json**

```json
[{"id":"coin","price":1},{"id":"key"}]
```

**tables.json**

```json
[{"id":"chest","entries":[{"item":"coin","weight":4,"count":10},{"item":"key","weight":1}]}]
```

Each list must have at least one record. IDs are case-sensitive strings with no surrounding whitespace, unique within each file. Price is optional and non-negative. Every entry needs an existing item and a positive relative weight. The weights above give an 80% chance of ten coins and a 20% chance of one key for a single weighted draw. Count defaults to one and must be a positive integer. Repeated JSON and YAML keys are rejected. Quote YAML IDs such as "on" and "001" to preserve strings.

## Install locally and automate

```sh
python -m pip install ".[yaml]"
lootlint examples/good/items.json examples/good/tables.yaml --json
```

For JSON alone use `python -m pip install .` or run the source directly. Add the validation command to your build after installing LootLint. Exit codes are 0 for success, 1 for data errors and 2 for a file, parsing or usage error. The JSON report includes version and errors with code, zero-based path and message. Argument parsing errors go to stderr.

## Contribute

Run `python -m unittest -v` from the root. Include a minimal synthetic example and expected result with an issue. Please omit private game assets. For new rules add a passing case and a failing case. The included GitHub Actions workflow tests this repository on Linux and Windows.

Scope for 0.1.0 is flat loot tables. Nested drops, game-specific exports and economy simulation are outside this release. MIT licensed.
