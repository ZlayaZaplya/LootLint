# Exporting weighted loot

## Godot 4

From the source root, choose a fresh absolute output path and run:

```sh
godot --headless --path adapters/godot --script export.gd -- /tmp/lootlint-example.json res://example.tres
```

The example project uses a Resource with a table_id string and entries array of dictionaries. Each entry contains item and weight. Optional count defaults to 1. Optional price, buy and sell are numeric. Copy the script into your own project for compatible resources. Only open trusted game projects. Pass additional resource paths after the output file. Each table needs a unique ID. Load the output in Import wizard and choose weights. Keep comparable IDs stable across builds.

## Unity Editor · experimental

Untested in Unity Editor. Only the CSV contract has been checked. Use a disposable project.

Copy the unity directory into Assets, keeping Editor as a subfolder. Create a LootLint/Weighted table asset from the Create menu. Set tableId and populate entries with positive weights and counts. Enable hasSell only for known selling prices. Select the assets and choose Tools → LootLint → Export selected tables. Open the CSV directly in Import wizard and confirm weights. Read IDs as text to retain leading zeros. If using another ScriptableObject, adapt the field access or populate these reference assets from your data. The editor integration has not been run in Unity.

These formats do not read arbitrary game code or infer cooldowns, nested pools or guaranteed drops.
