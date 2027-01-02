# Configurable balance rules

Provide a policies object in the current project, pass an external JSON file with node audit.cjs after.json before.json --policy rules.json, or paste policy JSON into the browser's optional policy editor. External policy overrides the current project's policy. CI uses policy input / LOOTLINT_POLICY. No automatic balancing edits are made.

```json
{
  "severity": "error",
  "forbid": ["REPEATABLE_GAIN", "ACQUISITION_LOST"],
  "max_indirect_probability_change_pp": 5,
  "max_indirect_relative_change_pct": 20,
  "rules": [
    {"id":"gold-cap","scope":"table","target":"chest","item":"gold","metric":"probability","max":0.2},
    {"id":"shop-margin","scope":"process","target":"refine","metric":"profit","min":0,"max":10},
    {"id":"daily-budget","scope":"currency","target":"coins","metric":"net_per_day","max":200},
    {"id":"sword-cost","scope":"item","target":"sword","metric":"acquisition_cost","max_delta_pct":15}
  ]
}
```

severity defaults to error; warning is also supported. Each rule may override severity. Errors fail the audit CI even without --fail-on-warning. Warnings fail only strict mode. forbid converts a named finding code into a rule finding.

Policy global indirect caps apply to **all** indirect/mixed changes, not just those flagged by the ordinary threshold. Percentage-point cap uses 0–100 units (5 = five pp); relative cap uses percent. max_indirect_changes counts metric rows. All three global checks require a baseline; cycles or missing comparison values can make a check unverifiable.

Rules have unique id, scope, target and metric, at least one of:
- min, max: inclusive current bound.
- max_delta_abs: absolute difference in metric units.
- max_delta_pct: relative percent magnitude; a nonzero change from zero breaches any finite relative cap.

Supported metrics:
- table: expected_value, expected_resale, opening_cost, net; probability or expected_units requires exactly one item or target_set selector. Probability uses fractional units (0.2 = 20%).
- item: acquisition_cost, reachable (1/0 in structural model).
- process: input_cost, resale, profit.
- currency: sources_per_day, sinks_per_day, net_per_day if rates are complete.

A missing price, model, target, frequency, baseline or incomparable currency is **unverifiable**, not a pass. Changing target-set membership makes a delta rule unverifiable. POLICY_VIOLATION and POLICY_UNVERIFIABLE state the rule and metric; POLICY_FORBIDDEN_FINDING identifies the triggering diagnostic. The report preserves both the rule evaluation and all underlying findings.

The included examples/deep/policies.json intentionally fails because the hidden probability shift exceeds five percentage points and a repeatable gain was introduced. Review the paths and adjust data or explicitly approve a different rule; LootLint does not make that decision for you.

## Coverage in 1.8.2

Read `policies.status` (pass, fail, unverifiable) separately from process exit status. A confirmed violation takes precedence over unverifiable checks. `complete: false` can accompany either outcome. `passed` is true only for pass. This covers configured checks within their model. Even a completed bounded search cannot exclude longer cycles.

New `coverage_gaps` identify disabled or truncated searches under a REPEATABLE_GAIN prohibition, changes to target membership, and, for global count or relative caps, unmatched or incomplete currency flows, changes of base currency and loss or recovery of selected table values. Probability-only caps ignore monetary gaps. Explicit rule failures and unavailable explicit values retain their own finding levels.

New gaps default to info. To block them add `"require_complete": true` to policies. This applies the policy severity (error by default, warning blocks only in strict mode). Existing prohibitions such as CYCLE_SEARCH_TRUNCATED still apply independently. Inspect findings and rules as well as coverage_gaps for other causes of incomplete checks.
