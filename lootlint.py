"""Check item catalogs and weighted loot tables before shipping."""
import argparse
import json
import math
from pathlib import Path
import sys

VERSION = "0.1.0"


def unique(pairs):
    data = {}
    for key, value in pairs:
        if not isinstance(key, str) or key in data:
            raise ValueError(f"duplicate or non-string key {key!r}")
        data[key] = value
    return data


def read(path):
    text = path.read_text(encoding="utf-8-sig")
    if path.suffix.lower() == ".json":
        def invalid(token):
            raise ValueError(f"invalid JSON number {token}")
        return json.loads(text, object_pairs_hook=unique, parse_constant=invalid)
    if path.suffix.lower() not in (".yaml", ".yml"):
        raise ValueError("expected .json, .yaml or .yml")
    try:
        import yaml
    except ImportError:
        raise ValueError("YAML requires PyYAML (pip install PyYAML)") from None

    class Loader(yaml.SafeLoader):
        def construct_mapping(self, node, deep=False):
            return unique(self.construct_pairs(node, deep=deep))

    try:
        return yaml.load(text, Loader)
    except yaml.YAMLError as exc:
        raise ValueError(str(exc)) from exc


def valid_id(value):
    return isinstance(value, str) and value and value == value.strip()


def number(value):
    return type(value) is int or (type(value) is float and math.isfinite(value))


def validate(items, tables):
    errors = []

    def fail(code, path, message):
        errors.append(dict(code=code, path=path, message=message))

    def records(rows, name):
        seen = {}
        if not isinstance(rows, list) or not rows:
            fail("LIST", name, "expected a non-empty list")
            return
        for index, row in enumerate(rows):
            path = f"{name}[{index}]"
            if not isinstance(row, dict):
                fail("OBJECT", path, "expected an object")
                continue
            key = row.get("id")
            if not valid_id(key):
                fail("ID", path + ".id", "expected a trimmed, non-empty string")
            elif key in seen:
                fail("DUPLICATE", path + ".id", f"{key!r} first used at {seen[key]}")
            else:
                seen[key] = path
            yield path, row

    catalog = set()
    for path, item in records(items, "items"):
        if valid_id(item.get("id")):
            catalog.add(item["id"])
        price = item.get("price", 0)
        if not number(price) or price < 0:
            fail("PRICE", path + ".price", "expected a non-negative number")

    for path, table in records(tables, "tables"):
        entries = table.get("entries")
        if not isinstance(entries, list) or not entries:
            fail("EMPTY", path + ".entries", "expected at least one reward")
            continue
        for index, entry in enumerate(entries):
            loc = f"{path}.entries[{index}]"
            if not isinstance(entry, dict):
                fail("OBJECT", loc, "expected a reward object")
                continue
            ref = entry.get("item")
            if not valid_id(ref):
                fail("REF", loc + ".item", "expected an item ID")
            elif ref not in catalog:
                fail("UNKNOWN", loc + ".item", f"item {ref!r} missing from catalog")
            weight = entry.get("weight")
            if not number(weight) or weight <= 0:
                fail("WEIGHT", loc + ".weight", "expected a positive weight")
            count = entry.get("count", 1)
            if type(count) is not int or count < 1:
                fail("COUNT", loc + ".count", "expected a positive integer")
    return errors


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--version", action="version", version=VERSION)
    parser.add_argument("items", type=Path)
    parser.add_argument("tables", type=Path)
    parser.add_argument("--json", action="store_true", help="machine-readable report")
    args = parser.parse_args(argv)
    inputs = []
    for path in [args.items, args.tables]:
        try:
            inputs.append(read(path))
        except (OSError, ValueError, RecursionError, OverflowError) as exc:
            errors = [dict(code="INPUT", path=str(path), message=str(exc))]
            status = 2
            break
    else:
        errors = validate(*inputs)
        status = int(bool(errors))
    if args.json:
        print(json.dumps(dict(version=VERSION, errors=errors)))
    else:
        for issue in errors:
            print("{code} {path}: {message}".format(**issue))
        print(f"{len(errors)} error(s)" if errors else
              f"OK: {len(inputs[0])} items, {len(inputs[1])} tables")
    return status


if __name__ == "__main__":
    sys.exit(main())
