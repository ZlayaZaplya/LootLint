# Auditing an economy without loot tables

Set `economy_only` to true on both snapshots. Supply items and an economy object. Omit tables or use an empty array. Omit roots and targets. Recipes remain optional. This flag is explicit so accidentally dropping tables from an ordinary project is still an error. In split imports set it in config.json. No loot odds or NO_DROP findings are produced. Loot-specific checks outside this scope can be unverifiable.

```json
{
  "economy_only": true,
  "items": [{"id":"input","buy":5},{"id":"output","sell":12}],
  "economy": {"base_currency":"credits","processes":[
    {"id":"deliver","inputs":{"input":2},"outputs":{"output":1},"repeatable":false}
  ]}
}
```

Use the full JSON for automation. For a human review from the source directory run

```sh
node audit.cjs examples/field/models/endless-sky/after.json examples/field/models/endless-sky/before.json --markdown
node audit.cjs examples/field/models/ss14/after.json examples/field/models/ss14/before.json --markdown
node audit.cjs examples/field/models/mindustry/after.json examples/field/models/mindustry/before.json --policy examples/field/require-path.json --markdown
```

The third example exits 1 because the example policy forbids loss of a modeled path. Without the policy warnings alone do not fail the default job. Use Cargo bounty in the browser for the second example. In the split-file reader, supply items.csv, economy.json and config.json with the flag. Do not use the flat Python checker for these models.

## Reading a result

- review.margin_transitions references economy_changes by zero-based index and identifies negative, even and positive per-action margins. It covers comparable matched process profits. It can appear independently of reporting thresholds. It does not change blocking rules. Null prices never establish a crossing. A nonzero residual near machine precision can set uncertain_sign and is excluded. Other calculations still use JavaScript numbers.
- In economy-only mode a change to or from an unknown valuation has comparable=false and is not a numeric threshold warning. Explicit policies can still block on unavailable data. Calibrated rules and bounded cycle checks remain separate.
- ACQUISITION_LOST.blockers lists unavailable immediate inputs for modeled production options when available. A lost source with no remaining producer need not have blockers. The reachability model checks existence of material types, without proving quantities, time, technology unlocks or a complete campaign route.

## Frozen examples

[Endless Sky #12930](https://github.com/endless-sky/endless-sky/pull/12930) uses linked Zaurak → Alcyone and a Zaurak → Menkar control. Input is one purchased unit at origin, output is one unit priced at destination. All 20 processes are held constant and marked nonrepeatable to isolate a single trip. Base quotes omit supply adjustments, travel, landing access, depreciation, risks and fees.

[Space Station 14 #41846](https://github.com/space-wizards/space-station-14/pull/41846) covers BountyCrayon only. Three FunArtSupplies crates satisfy one 24-crayon order. A synthetic payout item represents the reward once. Excludes extra sales, refunds, price multipliers, order availability and transport. No claim of unlimited repeatability.

[Mindustry #1181](https://github.com/Anuken/Mindustry/pull/1181) uses a construction requirement as a recipe. Initial material types are assumed. Missing plastanium blocks the modeled path. Adding a source restores it.

These are projections of selected revisions. No general Java, YAML or map language importer is implied. The case descriptions preserve assumptions that the engines apply outside these files.

## Reproduction

The paired inputs are ready under examples/field/models. To check the upstream projection, consult [sources.json](../examples/field/sources.json) for paths, first-parent and merged revisions, and Git blob identities. Reference code locations are in [mechanics.json](../examples/field/mechanics.json). Place the exact upstream files in SNAPSHOTS/PR_NUMBER/before/REPOSITORY_PATH and the corresponding after directory. Only the listed files are read. No upstream code is executed. Run from the source directory

```sh
node tools/read-field.cjs SNAPSHOTS > extracted.json
node tools/field-models.cjs new-models
node --test test_field.cjs
```

Compare extracted.json to examples/field/facts.json before using the models. The reader accepts only the pinned file identities, including restoration of an omitted final newline if that restores the exact blob. The model generator reads bundled facts and requires a new directory. A fresh release or changed format needs a new review. The distribution includes selected facts, models and tests, without full game source trees.
