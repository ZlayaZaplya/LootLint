# Cataclysm: Bright Nights import

LootLint checks a **documented subset of item group create() paths**, not the complete game spawn system. Groups are loaded from their native JSON arrays (or individual group objects). Select a root to restrict analysis to reachable groups. Provide all referenced group definitions.

## CLI (Node.js 22+)

```sh
node import-cataclysm.cjs path/to/groups.json another-directory --root my_group > current.json
node audit.cjs current.json
```

Multiple files and recursively scanned directories are supported. Non-item-group objects are ignored; malformed JSON fails. Symlinks inside directories are skipped. Repeat `--root` for several groups. Omit roots to check all named definitions. Optional `--catalog items.json` validates base item IDs and adds prices from a LootLint catalog; otherwise the catalog is inferred and leaf IDs are **not verified**.

Add `--target corrective=reading,bifocal` to measure the probability of at least one of those items in a single opening; repeat for more named sets. The audit also reports the expected total count of the set. Target members need not exist in both snapshots (an absent item contributes zero).

## Browser

Open `docs/audit.html` with all companion JS files. Select **Cataclysm: Bright Nights** for each snapshot, select all group files needed by its root, and optionally fill root IDs or target sets. Run audit. Native group files are handled entirely locally. For catalog validation and very large data, prefer the CLI; converted projects can be loaded in LootLint mode.

## Supported and excluded constructs

- `collection` (independent absolute integer percent gates) and `distribution` (relative integer weights). The legacy distribution format uses `items`.
- `entries`, `items`, `groups`, named references and nested inline collections/distributions; object, string or pair shortcuts as applicable. Missing `prob` defaults to 100; nonpositive values are disabled; collection values above 100 are clamped to 100 as in the pinned engine.
- Named group or item `count` as an integer, an inclusive pair or explicit min and max. Range span is bounded to 10,000. A zero-count exclusive branch retains its selection weight. Inline groups cannot specify count modifiers.
- Empty groups, including the reserved empty group name, and cycles (reported by the audit).
- Damage/dirt and custom flags are ignored **only** for base-ID occurrence and quantity analysis, with a scope notice. Prices, when supplied, are unconditional catalog values rather than damage-adjusted prices.
- Duplicate named definitions, purge/delete load-order logic, generated contents, explicit container/charges/other unsupported modifiers, map placement, inventory transformations and other unmodeled constructs are rejected if encountered in the reachable input. Resolve load order with the game engine or select a smaller supported root; do not strip a field if it affects the comparison.
- No item definitions are automatically downloaded; no whole-game probabilities, runtime loot distribution or economic effects are inferred from incomplete group data. The importer targets Bright Nights, not guaranteed compatibility with all Cataclysm forks.

The format and code were verified against [upstream documentation](https://docs.cataclysmbn.org/mod/json/items/item_spawn.html) and the [pinned game loader](https://github.com/cataclysmbn/Cataclysm-BN/blob/70879f9a39b3097abe8f4a88a477e36d378a13d0/src/item_factory.cpp#L3350-L3504), [group creation](https://github.com/cataclysmbn/Cataclysm-BN/blob/70879f9a39b3097abe8f4a88a477e36d378a13d0/src/item_group.cpp#L706-L754) and [repeat loop](https://github.com/cataclysmbn/Cataclysm-BN/blob/70879f9a39b3097abe8f4a88a477e36d378a13d0/src/item_group.cpp#L94-L134).

## Synthetic native-format test

`examples/cataclysm` contains fictional groups. The single gate chooses a token with probability 8% before; the repeated gate has probability 12.8%. Both are 30% after. Import with roots single_cache,double_cache and target tokens=blue_token,green_token. This demonstrates supported grammar, not a complete game integration.
