# LootLint 1.1.0 · game economy audit

**Find hidden balance changes before players do.** Compare two snapshots, trace untouched rewards, review costs and modeled economic dependencies. Runs locally, no account or upload.

[Try the interactive demo](https://zlayazaplya.github.io/LootLint/) · [Open the local start page](docs/index.html) · [Русская инструкция](START-RU.md)

## Your first audit

1. Open the demo or extract the release and open `docs/index.html`.
2. Click **Import your sheets** (CSV, TSV or flat JSON). Pick your current and previous data. Use stable item and table IDs, choose **relative weights** for exclusive draws or **independent probability** for independent events. Verify the mapping and previews. Missing prices are not zero.
3. Run audit. See **Changes** and search by item, table or reason; export JSON. Save your mapping to reuse it. Try the built-in Potion demo first: Sword weight 10→15, Potion weight 40 unchanged; Potion odds 80%→72.73% (−7.27 pp). It is a synthetic example, not a game bug.

[Import guide](docs/wizard.md) · [Workspace and split CSV](docs/workspace.md) · [Native schema](docs/reference.md) · [Model coverage, graph and history](docs/analysis.md)

## CLI and CI

Requires Node.js 22+; Python 3.10+ and optional PyYAML for the separate flat checker. From checkout:

```sh
node audit.cjs examples/audit/after.json examples/audit/before.json --markdown
node audit.cjs --workspace examples/economy --markdown
node history.cjs examples/history/1.json examples/history/2.json examples/history/10.json
node --test test*.cjs
python -m unittest
```

The weighted fixture and economic examples are synthetic. A policy may deliberately return exit 1. Invalid input returns exit 2; the full report is not emitted for invalid input.

[CI integration, exit codes and pinned checkout example](docs/ci.md) · [Economic audit](docs/field.md) · [Why a diff is insufficient](docs/impact.md) · [Probability and native import scope](docs/cataclysm.md).

Supported native import is a documented subset of Bright Nights JSON; generic JSON/CSV/TSV are not arbitrary game engine formats. The Godot example was checked with Godot 4.8; **Unity export is experimental, not verified in Unity Editor**. See [export adapters](adapters/README.md). Coverage measures known modeled fields, not completeness of a game's rules. Gain cycles are bounded; prices, time and probabilities require explicit model assumptions.

## Release and feedback

[Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [MIT code license](LICENSE) · [Provenance](NOTICE.md) · [First-use test](FIRST-USE.md).

Historical projections are reserved for private QA; no external adoption is claimed. The tool does not send project files over the network during a local audit.
