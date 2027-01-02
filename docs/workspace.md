# A repeatable comparison folder

Open **Economy audit → Open folder** and select examples/workspace. If folder selection is unavailable, use **Open comparison** and select all five files together. The sample lowers the coin weight from 80 to 50. The unchanged scrap reward rises from 16% to about 22.86%. Its 6.86 percentage-point change exceeds the five-point policy.

The browser runs the comparison locally. **Overview** lists consequences. Select **Inspect changes** for the affected reward. In **Changes**, search for the contributor coin, choose probability and enable indirect/mixed. **Findings** searches codes and named rules. **Economy & rules** includes margins, currency flows and explicit constraints. **Tables** shows full per-table odds. Lists use 40-row pages. Filters never rewrite the audit or the downloaded JSON. Ctrl or Command + Enter runs the audit. Changing input invalidates the previous report.

## Pick one input layout

1. Two native snapshots called before.json and after.json, optionally with a separate policies.json. File order does not matter. Try examples/deep or examples/field/models/ss14.
2. A before directory and an after directory. Each contains a project.json or [standard split exports](interchange.md). A native before.json with a split after directory also works. A root policies.json overrides rules in the current snapshot.
3. A dedicated directory with a lootlint.json filename map. See [the working example](../examples/workspace/lootlint.json).

```json
{
  "before": {"items.csv":"catalog.csv","tables.csv":"rewards-old.csv"},
  "after": {"items.csv":"catalog.csv","tables.csv":"rewards-new.csv"},
  "policy":"limits.json"
}
```

Keys are standard interchange roles. Values name selected JSON or CSV files with matching extensions. Bind a shared file twice only if the data is identical in both versions. The optional policy key names a JSON policy file. Include every selected data file in the map. For a native snapshot use project.json as the role. For a project without drops, set economy_only in each config.json and bind the [economy inputs](field.md).

Use a dedicated export directory. The readers select top-level JSON and CSV files and direct children of before/ and after/. They ignore deeper paths and other extensions. Names and aliases are case-sensitive. An extra unmapped data file, duplicate role or absent snapshot is an error. No paths outside the selected files are resolved. A mapping binds filenames only. The game's exporter must still provide the documented columns and semantics. For native Cataclysm use the individual panels or the existing cataclysm-bn CI format.

The browser accepts up to 100 comparison files totaling 20 MB. It replaces both editors and the comparison policy on successful load. An invalid comparison invalidates the old report. Save edits before replacing the input. The current threshold stays in effect. The dedicated CLI can also process larger exports subject to available memory.

## Run from a game repository

Assume a local LootLint checkout in tools/LootLint and the exported snapshots in balance/compare. Write reports outside the input directory. Run the following from the game root.

```sh
node tools/LootLint/audit.cjs --workspace balance/compare > balance-report.json
node tools/LootLint/audit.cjs --workspace balance/compare --markdown > balance-review.md
```

From the LootLint checkout itself run these examples. The first exits 0. The second deliberately exits 1. A missing input or invalid file returns 2.

```sh
node audit.cjs --workspace examples/field/models/ss14
node audit.cjs --workspace examples/workspace --markdown
```

## Local CI and the composite action

```yaml
- uses: actions/checkout@v4
- id: balance
  uses: ./tools/LootLint
  with:
    format: workspace
    current: balance/compare
    report: balance-report.json
```

For local CI set LOOTLINT_FORMAT=workspace, LOOTLINT_CURRENT to the comparison directory and LOOTLINT_REPORT to a separate path, then run node ci.cjs. Leave baseline unset since the folder holds both snapshots. No automatic Git checkout or upload is performed by the local CLI.

The report field policy_source records external, workspace, project or none. Explicit --policy, LOOTLINT_POLICY or a manually edited browser policy takes priority over a root comparison policy. The latter takes priority over rules inside the current project. No implicit merging occurs. A policy inside the after directory belongs to that project.

For CI consume report-path only on passed or failed. On invalid input the action emits result=invalid with an empty report-path and finding-count. An earlier file at the requested path is preserved and must be considered stale. In shell automation use a fresh path per run and read the exit code before using any report.
