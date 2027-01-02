# LootLint

**1.0.0 · [Import your own loot sheet](docs/wizard.md)**. Open docs/audit.html locally and choose **Import wizard**. Try current.csv and previous.csv from examples/wizard. A change to Sword reduces the untouched Potion chance from 80% to 72.73%.

![LootLint checks an item catalog against a loot table](docs/lootlint.svg)

**Find hidden balance changes before players do.** Compare two snapshots, trace changes in rewards that were never edited, follow acquisition-cost dependencies, prove repeatable gain sequences, model currency flows, and enforce explicit balance rules. Use the local browser app or the dependency-free Node.js CI runner. The Python CLI remains available for flat JSON/YAML tables.

**[Open local Economy Audit →](docs/audit.html)** · **[Local simulator →](docs/index.html)** · [Repository](https://github.com/ZlayaZaplya/LootLint) · [Инструкция на русском](START-RU.md) · [Data format and errors](docs/reference.md) · [Contribute](CONTRIBUTING.md) · [MIT](LICENSE)

## Economy audit · 1.0.0

[Compare a project folder](docs/workspace.md). In the audit page select **Open folder** and choose **examples/workspace**. Search for coin in Changes to see which untouched rewards moved. Use the same export from a terminal.

```sh
node audit.cjs --workspace examples/workspace --markdown
```

The example deliberately exits 1 because a chance moved more than five percentage points. For a passing example, replace examples/workspace with examples/field/models/ss14.

[Audit projects without loot tables](docs/field.md). Try **Cargo bounty** to see how a reward change affects the margin of one order. The bundled cases cover fixed quotes in Endless Sky, one Space Station 14 order and a Mindustry construction requirement. Each model states its assumptions and includes a before/after pair.

[Read the change review guide](docs/review.md). Choose **Impact demo** to trace a changed weight into an unchanged parent. Add `--markdown` to the audit command for a readable review. The default output remains JSON.

Open docs/audit.html from the extracted archive and choose **Impact demo**. English is the default, with a Russian toggle.

**Why LootLint instead of reading a diff?** In a pinned upstream game-data change, the total weight of 11 rewards fell from 555 to 335 after three weights were edited. Eight unchanged rewards each gained **65.67%** relative probability. In the new mixed-roll example, an untouched parent table's token goes from 36% to 41⅓%; the report traces the changed sibling, denominator and dependent parent, without adding overlapping probabilities.

[Hidden-effects explanation and real-case verifier](docs/impact.md) · [Deep economy model](docs/economy.md) · [Policies](docs/policies.md) · [JSON/CSV interchange](docs/interchange.md).

```sh
node audit.cjs examples/deep/after.json examples/deep/before.json --policy examples/deep/policies.json > report.json
```

This example intentionally exits 1 because the policy finds disallowed changes and a repeatable gain. The full report is still emitted.

The **Basic demo** compares two fictional releases.

| Chest metric | Before | After |
| --- | ---: | ---: |
| Ring chance | 12.5% | 25% |
| Mean openings to first ring | 8 | 4 |
| Expected reward value | 5.75 | 8.50 |
| Profit per crafted ring sold | −3 | +9 |

Buy four ore for 12, spend 3 on crafting fees and sell the ring for 24. The audit shows the full chain so you can check whether that margin is intentional.

[Audit guide and CI command](docs/audit.md) · [Before JSON](examples/audit/before.json) · [After JSON](examples/audit/after.json)

## Import real game data

LootLint now reads a documented subset of Cataclysm: Bright Nights item groups directly, including independent collection entries, weights, nested groups, repeated draws and inclusive count ranges. Use selected roots to audit a particular drop table and optional target sets to measure the chance of **any** of several related items.

```sh
node import-cataclysm.cjs examples/cataclysm/before.json --root child_bag --target corrective=reading,bifocal > before.json
node import-cataclysm.cjs examples/cataclysm/after.json --root child_bag --target corrective=reading,bifocal > after.json
node audit.cjs after.json before.json > report.json
```

The example models the probability structure of a real upstream balance change without bundling game data. For split generic exports, also use node import-project.cjs items.csv tables.csv (see [interchange](docs/interchange.md)). Repeated draws make expected quantity different from the probability of at least one drop: the child path goes from **0.3356015625%** to **3.75%**. [Reproduce the upstream experiment and review importer limitations](docs/cataclysm.md).

## GitHub Action

In a checkout containing this version, add this step to a workflow after checkout (the public baseline does not yet include it):

```yaml
- uses: ./
  with:
    current: data/after.json
    baseline: data/before.json
    threshold: '20'
    fail-on-warning: 'false'
```

The action adds a Markdown job summary and writes the full JSON report. It does not post comments or require a write token. After a future approved publication, pin the external action to a reviewed commit SHA. [Action inputs, base/head checkout example and exit codes](docs/ci.md).

## Browser simulator · 1.0.0

[Open the local simulator](docs/index.html) and select **Run simulation** to try 100,000 openings. Your files stay on your device.

For offline use, extract the archive and open [docs/index.html](docs/index.html) in a modern browser. No installation, account or local server is needed. The GitHub file viewer shows the source.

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
{"version": "1.0.0", "errors": []}
```

| If you need… | Use |
| --- | --- |
| A minimal JSON example | [Catalog](examples/good/items.json) and [tables](examples/good/tables.json) |
| Several mistakes to debug | [Broken catalog](examples/broken/items.json) and [broken tables](examples/broken/tables.json) |
| YAML or an installed command | [Local installation](docs/reference.md#installation) |
| A build check | [Exit codes and automation](docs/reference.md#automation) |

The Python CLI and flat browser simulator accept flat weighted tables. Use the economy audit for nested/independent tables and the Cataclysm adapter for supported engine-specific data.

## Help improve LootLint

[Report a problem](https://github.com/ZlayaZaplya/LootLint/issues/new/choose) with a small fictional example, or [suggest a validation rule](CONTRIBUTING.md). See the [test workflow](.github/workflows/check.yml) and [change history](CHANGELOG.md).
