# Deep economy model (0.9 milestone)

Legacy items, tables, roots, recipes and purchase/sale audit continue to work. Use an optional economy object for deterministic multi-input/multi-output processes, currencies, structural reachability and constructive positive-cycle witnesses.

```json
{
  "base_currency": "coins",
  "initial_items": ["ore"],
  "recipe_rates": {"smelt": 2},
  "processes": [
    {"id":"refine","inputs":{"ore":2},"outputs":{"ingot":1,"scrap":1},"currency_delta":{"coins":-1},"runs_per_day":4},
    {"id":"daily_reward","currency_delta":{"coins":10},"runs_per_day":1,"repeatable":false}
  ],
  "check_reachability": true,
  "max_cycle_steps": 4,
  "max_cycle_checks": 50000
}
```

All item IDs must exist in the catalog. Input/output counts must be positive safe integers. Currency deltas are signed finite numbers by currency ID; positive is received, negative spent. base_currency names the single unit of catalog buy/sell/price, legacy recipe fees and opening cost (default coins). Distinct currencies are not automatically exchanged or valued. repeatable defaults true; false excludes an action from repeatable profit and cycle derivations. runs_per_day is an explicit scenario assumption, not measured player behavior. Recipe rates optionally specify execution frequencies for existing recipe IDs.

## Results

- **Acquisition costs:** lowest known modeled costs through catalog purchases, legacy recipes and repeatable deterministic processes with one output unit, nonpositive base-currency delta and no other currency delta. The report gives the step plan. Multi-output costs are not arbitrarily allocated to one output. Unknown costs are not free.
- **Process margin:** total known input acquisition cost versus the total resale of every output plus base-currency delta. Missing prices or unpriced currencies make the margin unknown. Positive margin warrants review, not proof of exploit. No stock, capital, time or inventory limits are inferred.
- **Structural reachability:** mark potential sources from selected valid loot roots, purchases and initial items; iterate recipes/processes when all input IDs are reachable. This is not quantitative feasibility, actual currency availability, playability, or complete game-world proof. Unreachable means in the specified model; invalid roots make the check unavailable. A before/after lost route is flagged even if the item entry was unchanged.
- **Currency flow:** explicit known sources/day, sinks/day and net/day, including legacy recipe fees at declared rates. Unknown rates are listed and make the result incomplete, never implicitly zero. Currency budgets are scenarios, not inflation forecasts or real player telemetry. Purchases, sales and openings are not assumed to be global currency sources/sinks; explicitly model transactions if needed.
- **Repeatable positive gain:** search connected sequences of up to 1–6 steps (default 4) and bounded checks (1–200,000, default 50,000). For each witness the exact sequence, starting seed and nonnegative net resource/currency changes are displayed, with at least one positive gain. The same seed makes each repeat feasible in the modeled deterministic actions. Fee-bearing or material-deficit paths are not free-gain witnesses. No conclusion that a hidden cycle cannot exist if none is found. Search ignores stock/time/cooldown and caps; validate whether the witness is possible in the actual game. Search stops at 25 witnesses and reports truncation. Floating-point currencies require care with precision.
- **Economic comparison:** costs, process resale/margins, complete currency-flow scenarios and lost acquisition paths; unchanged downstream processes can be indirect effects. Base currency changes prevent like-for-like monetary comparisons.

## Example

examples/deep models an unchanged parent reward table, changed competing reward weight, changed ore price and a new repeatable item-duplication action. Run the audit on both snapshots; select **Impact demo** in the browser. The process margin decreases 6→4 even though the polish definition is unchanged. The repeatable duplication has a concrete seed of one charm and net gain of one charm. The unavailable catalog item is deliberately not reachable in the example.

For each reported repeatable gain, balances_after_steps gives the positive stock after each action starting with starting_seed. A zero balance is omitted. Cycle checks use integer scaling of the decimal forms of already parsed JavaScript numbers. This cannot recover precision lost while parsing input. Other monetary calculations still use floating point.

In 1.8.2, ACQUISITION_GAINED reports a modeled 0 → 1 transition for an item in both catalogs when both snapshots have reachability results. It is an informational finding, flagged as a structural change. A new buy or initial source is direct. Other gains are treated as derived and can affect indirect caps. A newly added ID alone is not a restoration. Add the code to policies.forbid if a new path should block CI.
