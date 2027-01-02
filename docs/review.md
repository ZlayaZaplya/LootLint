# Reviewing a balance change

Open the audit page and choose **Impact demo**, or run these commands from the project root.

```sh
node audit.cjs examples/deep/after.json examples/deep/before.json --policy examples/deep/policies.json --markdown > review.md
node audit.cjs examples/deep/after.json examples/deep/before.json --policy examples/deep/policies.json > report.json
```

Both examples exit 1 by design. The current policy forbids a repeatable gain and limits probability shifts. A competing reward loses one unit of weight. In the unchanged parent, the chance of getting at least one token rises from 36% to 41.33%. The relative increase is 14.81%, below the ordinary 20% threshold. The absolute shift is 5.33 percentage points, above the policy limit of 5. The two measures answer different questions.

## JSON contract

- The additive review object contains counts, history, lead_index, weight_locations, en and ru. The last two arrays hold display sections with title, lines and hidden. Use the numerical fields and findings for automation. CLI Markdown and the local CI summary are in English.
- metric_rows counts table and economic changes. objects counts distinct table + item, table + target set, table alone, or economic scope + target combinations. indirect_rows and indirect_objects restrict this to indirect and mixed effects. max_indirect_changes still counts metric rows. flagged_tables and flagged_economy count rows reaching the ordinary threshold, including changes from zero under the existing flag logic.
- violated_rules counts distinct named rules, prohibited codes and global caps. violations counts their individual hits. unverifiable counts POLICY_UNVERIFIABLE findings. A partial flow can also appear in the scope notes without invalidating an unrelated rule. Job status still follows finding severity and the warning setting.
- lead_index is a zero-based index into changes or null. Selection favors probability point violations, nested weight effects and changes below the reporting threshold. Additional table changes are ranked by absolute relative magnitude, excluding the lead. Effects with no relative percentage are listed separately. The full data stays in changes and economy_changes.
- For the first competing reward in a highlighted normalization, weight_locations points into the native project using JSON Pointer. Original file basenames and one-based key lines are shown when the native reader retains them. Repeated entries can contribute to an aggregate weight. Converted projects and pasted text do not imply original engine line numbers.
- With a baseline, history compares single-snapshot observations by code and target, adding currency or action identity where relevant. It also checks the current named minimum and maximum bounds against each snapshot. introduced, persistent, resolved and uncertain describe observations in the supplied model. A disappeared observation does not prove a fix. Missing values, changed target sets, disabled or truncated searches can prevent comparison. Delta-only policies need two snapshots per evaluation and have no prior outcome inferred from this pair. Existing violations still block under the original severity settings.
- Group examples illustrate one possible contributor. Several contributors can share one effect. Adding group counts can double-count objects. Audit findings cannot establish author intent.
