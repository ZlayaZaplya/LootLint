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

Use a synthetic economy-only pair: `node audit.cjs examples/economy/after.json examples/economy/before.json --markdown`. Two Wood units cost 20; Plank resale changes 16→24; the fixed delivery margin changes −4→4. Browser **Trade margin** is a separate fictional example. No real-game data bundled.

## Reading a result

- review.margin_transitions references economy_changes by zero-based index and identifies negative, even and positive per-action margins. It covers comparable matched process profits. It can appear independently of reporting thresholds. It does not change blocking rules. Null prices never establish a crossing. A nonzero residual near machine precision can set uncertain_sign and is excluded. Other calculations still use JavaScript numbers.
- In economy-only mode a change to or from an unknown valuation has comparable=false and is not a numeric threshold warning. Explicit policies can still block on unavailable data. Calibrated rules and bounded cycle checks remain separate.
- ACQUISITION_LOST.blockers lists unavailable immediate inputs for modeled production options when available. A lost source with no remaining producer need not have blockers. The reachability model checks existence of material types, without proving quantities, time, technology unlocks or a complete campaign route.

