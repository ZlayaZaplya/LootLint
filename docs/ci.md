# GitHub Action and local CI

LootLint's composite action runs the dependency-free Node.js auditor with a full JSON output and a short GitHub Actions job summary. It uses no write token, comments, bots, telemetry or network requests to third parties apart from GitHub's checkout/setup steps configured by the workflow.

[Comparison folders, policy precedence and stale outputs](workspace.md)

## Quick integration

After the usual checkout step, use the action with the current and optional baseline data:

```yaml
permissions:
  contents: read
jobs:
  balance:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: ./
        id: audit
        with:
          current: game/current.json
          baseline: game/before.json
          threshold: '20'
          fail-on-warning: 'false'
      - uses: actions/upload-artifact@v4
        if: ${{ always() && steps.audit.outputs.report-path != '' }}
        with:
          name: lootlint-report
          path: ${{ steps.audit.outputs.report-path }}
```

This candidate is local; use the composite action from this checkout. Only after an approved publication reference the external repository at an exact reviewed commit SHA. The supplied `current` and `baseline` are data files, not Git refs. For a pull request, use two checkouts at `github.event.pull_request.head.sha` and `github.event.pull_request.base.sha` into separate directories, pass their corresponding paths, and define the workflow on `pull_request`, not `pull_request_target` when analyzing untrusted contributions.

## Inputs

| Input | Meaning |
|---|---|
| current | Required current LootLint JSON project or Cataclysm file/directory or comparison folder |
| baseline | Optional prior snapshot, same format |
| format | `lootlint` (default), `workspace` (both snapshots in current, leave baseline empty), `interchange` (split JSON/CSV directory), or `cataclysm-bn` |
| roots | Comma-separated named Cataclysm roots (optional) |
| targets | Cataclysm sets: `name=item1,item2; second=item3` |
| current-catalog / baseline-catalog | Optional respective LootLint catalogs for native import |
| policy | Optional external policy JSON, overriding current project policies |
| threshold | Relative change threshold, default 20% |
| fail-on-warning | `true` to treat warnings as failures, default `false` |
| report | JSON report path, default `lootlint-report.json` |

For LootLint project input, roots/targets/catalog are part of the JSON itself. For Cataclysm import, use e.g. `format: cataclysm-bn`, `current: head/data/json/itemgroups`, `baseline: base/data/json/itemgroups`, and `roots: supported_group`. Include all required group data (a root may depend on files outside an itemgroups folder); unsupported structures fail rather than producing a misleading score.

Outputs: `report-path` (absolute path), `result` (`passed`, `failed`, or `invalid`), `finding-count`. The process exits 0 on success, 1 for structural errors or strict warnings, 2 for invalid input. A complete report is written for 0/1; on invalid input there is no new report. Choose a separate report path outside any input directory. The report includes all measured effects, grouped indirect causes, exact cycle witnesses, and policy results.

Locally, the same runner is available without GitHub:

```sh
LOOTLINT_CURRENT=examples/audit/after.json LOOTLINT_BASELINE=examples/audit/before.json node ci.cjs
```

In PowerShell set the respective `$env:LOOTLINT_CURRENT` and `$env:LOOTLINT_BASELINE` variables before `node ci.cjs`. For native input use `LOOTLINT_FORMAT=cataclysm-bn`; environment variables correspond to the listed inputs in uppercase with underscores.
