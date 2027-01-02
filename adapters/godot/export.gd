extends SceneTree
# godot --headless --path adapters/godot --script export.gd -- output.json res://example.tres
func _initialize() -> void:
    var args := OS.get_cmdline_user_args()
    if args.size() < 2:
        fail_export("Supply destination.json and one or more resource paths")
        return
    var rows := []
    for path in args.slice(1):
        var table := ResourceLoader.load(path)
        if not table or not table.get("table_id") is String or not table.get("entries") is Array:
            fail_export("Missing table_id or entries in " + path)
            return
        for entry in table.entries:
            if not entry is Dictionary or not entry.has_all(["item","weight"]):
                fail_export("Expected item and weight in " + path)
                return
            for key in entry:
                if key not in ["item","weight","buy","sell","price","count"]:
                    fail_export("Unsupported field " + str(key))
                    return
            var row: Dictionary = entry.duplicate()
            row["table"] = table.table_id
            row["count"] = entry.get("count", 1)
            rows.append(row)
    if rows.is_empty() or not args[0].ends_with(".json") or FileAccess.file_exists(args[0]):
        fail_export("Choose a new .json destination and nonempty inputs")
        return
    var file := FileAccess.open(args[0],FileAccess.WRITE)
    if not file:
        fail_export("Cannot write " + args[0])
        return
    file.store_string(JSON.stringify(rows,"  ",true,true))
    file.flush()
    if file.get_error() != OK:
        fail_export("Write failed")
        return
    file.close()
    print("Exported ", rows.size(), " entries")
    quit(0)

func fail_export(message: String) -> void:
    push_error(message)
    quit(1)
