# Contributing to LootLint

Start with the [working example](README.md) and check the [rules](docs/reference.md). A report showing a false positive is as useful as a code change.

## Report a problem

[Open an issue](https://github.com/ZlayaZaplya/LootLint/issues/new/choose) with your Python and LootLint versions, the command, a tiny fictional catalog and table, and the expected and actual output. Remove private assets, credentials and identifying paths.

## Test a change

From the repository root, use a Python 3.10+ virtual environment.

```sh
python -m pip install ".[yaml]"
python -m unittest -v
python lootlint.py examples/good/items.json examples/good/tables.json
```

The [workflow](.github/workflows/check.yml) targets Windows and Linux. Keep JSON validation usable without PyYAML.

## Submit a pull request

Use a branch on your fork. Explain the user-facing change and how you verified it. For a validation rule, add one passing and one failing example to the tests, document its code in the reference and check the JSON report. Flag changes to exit codes or existing data formats so downstream build scripts can be updated.
