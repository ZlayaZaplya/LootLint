# Explainable side effects

A plain source diff can show edited weights. It cannot reliably tell a designer which unchanged rewards, dependent tables or downstream crafting margins changed. LootLint compares the values of two evaluated snapshots, including effects **below** the ordinary relative change threshold.

## Classification

Each probability, expected quantity and economic change includes impact.kind:
- direct: the compared reward entry or relevant local definition changed;
- indirect: a sibling denominator, referenced group, catalog value or upstream acquisition path changed while the specific compared value is derived;
- mixed: direct and indirect evidence both exist;
- unattributed: values changed but the available dependency evidence is insufficient to identify a specific cause.

For table changes, impact.reasons contains dependency paths and when supported the old/new total weights, other-branch weights and a list of edited siblings. side_effects includes indirect/mixed rows even below the configured report threshold. impact_groups deduplicates affected table/reward pairs by shared cause, with full changes retained separately. Group flagged_count counts affected metric rows, not unique items. Economic changes and indirect economic changes are also reported separately.

For probability changes the JSON reports the signed difference in percentage points and mean independent openings to first hit, if finite. This is not a time-to-drop guarantee or a pity-system model. Multiple simultaneous edits can interact: dependency evidence identifies supported contributors, not exact additive attribution or the designer's intent. Recommendations are reviews, not automated changes.

## Reproduce the neutral nested case

```sh
node audit.cjs examples/deep/after.json examples/deep/before.json > report.json
```

Before: an unchanged root independently awards a token at 20% and calls a weighted child at 40%. The child has token weight 2, competitor weight 2. After: only competitor weight becomes 1. Token at the root:
- P(any) = 1 − (1 − 0.2)(1 − 0.4 × 0.5) = 36%.
- After = 1 − (1 − 0.2)(1 − 0.4 × 2/3) = 41⅓%.
- Expected units = 0.4 → 0.4666667. The two paths overlap; adding their probabilities would be wrong.

Derived change: +5⅓ percentage points, +14.81% relative, even below the 20% ordinary threshold. The report traces root → child → changed competitor weight 2→1, denominator 4→3. The acquisition-cost example separately shows an ore buy price change increasing the cost of ingot and charm, and reducing the unchanged polish process margin from 6 to 4.

## Reproduce a pinned real weighted-table case

[Bright Nights PR #10723](https://github.com/cataclysmbn/Cataclysm-BN/pull/10723) changed three of eleven weighted reward rows. The total dropped 555 → 335; eight unchanged rows gained 65.6716% relative odds. The verifier derives the weights from original game JSON, checks stable row identities and emits only anonymous reward IDs:
- [Before snapshot](https://github.com/cataclysmbn/Cataclysm-BN/tree/474a0fe931c8fbf2429aec26a05120017304e958)
- [After snapshot](https://github.com/cataclysmbn/Cataclysm-BN/tree/a3adf8cf74e1c127c5186320d1b33906714b29a8)

Download the two source JSON files containing the named group referenced in the verifier and run node tools/verify-hidden-case.cjs before.json after.json. The neutral regression with anonymous IDs is part of test_deep.cjs. The original source is not bundled. This is a path-level game balance change, not proof it was unintended. Controls: proportional weight scaling or reorder causes no probability difference; an unresolved reference fails closed.

Each nested explanation follows edges from a single snapshot. The report retains one representative path per modified descendant and sets paths_truncated on the change when more than 12 distinct candidates exist. These paths identify possible contributors. They do not assign intent or isolate the numerical contribution of each edit.
