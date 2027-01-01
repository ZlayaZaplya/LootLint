# LootLint

![LootLint checks an item catalog against a loot table](docs/lootlint.svg)

**Catch broken rewards before players open a chest.** LootLint is a Python command-line tool for checking item IDs, prices, drop weights and quantities across two local files. It runs offline with the Python standard library for JSON. YAML support is optional.

**[Download ZIP](https://github.com/ZlayaZaplya/LootLint/archive/refs/heads/main.zip)** · [Инструкция на русском](START-RU.md) · [Data format and errors](docs/reference.md) · [Contribute](CONTRIBUTING.md) · [MIT](LICENSE)

## Try a broken drop

A designer renamed a wrench to a hammer in the catalog. The garage still awards a wrench. Both files are valid JSON, but the reward points to an item that no longer exists.

![LootLint reports UNKNOWN in the second reward. Restoring the wrench ID in the catalog makes the check pass.](docs/demo.svg)

With **Python 3.10+**, open a terminal in the extracted folder or clone the repository.

```sh
git clone https://github.com/ZlayaZaplya/LootLint.git
cd LootLint
```

Run this command first. It deliberately exits with code 1.

```sh
python lootlint.py examples/renamed-items.json examples/good/tables.json
```

```text
UNKNOWN tables[0].entries[1].item: item 'wrench' missing from catalog
1 error(s)
```

The indices start at zero. Look at the **second reward in the first table**. If the wrench is still the intended reward, restore its ID in the catalog. If the rename was intentional, update the reward instead.

Check the corrected catalog against the same table.

```sh
python lootlint.py examples/good/items.json examples/good/tables.json
```

```text
OK: 2 items, 1 tables
```

On Windows, use `py` in place of `python`. For a second demo, double-click [DEMO.cmd](DEMO.cmd) after extracting the ZIP. It shows five errors and then a passing run.

## Check your game

Export two UTF-8 arrays in the [documented format](docs/reference.md). Pass the catalog first, then the loot tables. LootLint reads the files without modifying them.

```sh
python lootlint.py examples/good/items.json examples/good/tables.json --json
```

```json
{"version": "0.1.0", "errors": []}
```

| If you need… | Use |
| --- | --- |
| A minimal JSON example | [Catalog](examples/good/items.json) and [tables](examples/good/tables.json) |
| Several mistakes to debug | [Broken catalog](examples/broken/items.json) and [broken tables](examples/broken/tables.json) |
| YAML or an installed command | [Local installation](docs/reference.md#installation) |
| A build check | [Exit codes and automation](docs/reference.md#automation) |

Version 0.1.0 validates flat, weighted tables. It does not simulate drops, evaluate game balance or read engine-specific assets directly.

## Help improve LootLint

[Report a problem](https://github.com/ZlayaZaplya/LootLint/issues/new/choose) with a small fictional example, or [suggest a validation rule](CONTRIBUTING.md). See the [test workflow](.github/workflows/check.yml) and [change history](CHANGELOG.md).
