# LootLint

![LootLint checks an item catalog against a loot table](docs/lootlint.svg)

**Find balance changes before players do.** Compare two versions of your loot tables, trace nested rewards and check whether buying materials, crafting an item and selling it earns currency. Run a browser audit locally or automate the same checks with Node.js. The Python CLI handles flat JSON and YAML tables.

**[Open Economy Audit →](https://zlayazaplya.github.io/LootLint/audit.html)** · **[Try LootLint in your browser →](https://zlayazaplya.github.io/LootLint/)** · [Download ZIP](https://github.com/ZlayaZaplya/LootLint/archive/refs/heads/main.zip) · [Инструкция на русском](START-RU.md) · [Data format and errors](docs/reference.md) · [Contribute](CONTRIBUTING.md) · [MIT](LICENSE)

## Economy audit · 0.4.0

The [interactive example](https://zlayazaplya.github.io/LootLint/audit.html) compares two fictional releases.

| Chest metric | Before | After |
| --- | ---: | ---: |
| Ring chance | 12.5% | 25% |
| Mean openings to first ring | 8 | 4 |
| Expected reward value | 5.75 | 8.50 |
| Profit per crafted ring sold | −3 | +9 |

Buy four ore for 12, spend 3 on crafting fees and sell the ring for 24. The audit shows the full chain so you can check whether that margin is intentional.

[Audit guide and CI command](docs/audit.md) · [Before JSON](examples/audit/before.json) · [After JSON](examples/audit/after.json)

## Browser simulator · 0.4.0

[Open the simulator](https://zlayazaplya.github.io/LootLint/) and select **Run simulation** to try 100,000 openings. Your files stay on your device.

For offline use, **[download the project](https://github.com/ZlayaZaplya/LootLint/archive/refs/heads/main.zip)**, extract it and open [docs/index.html](docs/index.html) in a modern browser. No installation, account or local server is needed. The GitHub file viewer shows the source.

1. Run the five-item demo or drop [items.json](examples/good/items.json) and [tables.json](examples/good/tables.json) together.
2. Select a table, edit counts and weights, then select a chart segment to inspect its contribution.
3. Simulate up to one million openings of the selected table. Save the project to continue editing later or download the report.

[Browser guide and GitHub Pages setup](docs/browser.md) · [Инструкция для браузера](START-RU.md#браузер)

## What is a garage opening worth?

Run these commands from the repository root with Python 3.10+ ([setup](#try-a-broken-drop)).

```sh
python lootlint.py examples/good/items.json examples/good/tables.json --analyze
python lootlint.py examples/good/items.json examples/good/tables.json --simulate 1000000 --seed 42
```

| Reward | Chance | Value when drawn | Contribution per draw |
| --- | ---: | ---: | ---: |
| 1 radio | 25% | 120 | 30 |
| 2 wrenches | 75% | 60 | 45 |

**Expected value per opening is 75.** A million simulated draws with seed 42 on Python 3.12 gave 75.03822. Change a weight or quantity and run again to compare the prediction with the sample.

[Analysis fields, missing prices and reproducible simulations](docs/reference.md#analysis-and-simulation)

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
{"version": "0.4.0", "errors": []}
```

| If you need… | Use |
| --- | --- |
| A minimal JSON example | [Catalog](examples/good/items.json) and [tables](examples/good/tables.json) |
| Several mistakes to debug | [Broken catalog](examples/broken/items.json) and [broken tables](examples/broken/tables.json) |
| YAML or an installed command | [Local installation](docs/reference.md#installation) |
| A build check | [Exit codes and automation](docs/reference.md#automation) |

LootLint supports flat weighted tables. Export engine-specific assets before checking them.

## Help improve LootLint

[Report a problem](https://github.com/ZlayaZaplya/LootLint/issues/new/choose) with a small fictional example, or [suggest a validation rule](CONTRIBUTING.md). See the [test workflow](.github/workflows/check.yml) and [change history](CHANGELOG.md).
