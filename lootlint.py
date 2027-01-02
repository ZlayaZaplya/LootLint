"""Validate, analyze and simulate weighted loot tables."""
import argparse
from bisect import bisect_right
from fractions import Fraction
from itertools import accumulate
import random
import json
import math
from pathlib import Path
import sys

VERSION = "1.1.0"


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
        def decimal(token):
            value = float(token)
            mantissa = token.lower().split("e")[0]
            if not math.isfinite(value) or (value == 0 and any(c in "123456789" for c in mantissa)):
                raise ValueError(f"JSON number out of range: {token}")
            return value
        return json.loads(text, object_pairs_hook=unique, parse_constant=invalid, parse_float=decimal)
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
        if table.get("mode", "distribution") != "distribution":
            fail("MODE", path + ".mode", "flat CLI only supports distributions; use audit.cjs")
        entries = table.get("entries")
        if not isinstance(entries, list) or not entries:
            fail("EMPTY", path + ".entries", "expected at least one reward")
            continue
        for index, entry in enumerate(entries):
            loc = f"{path}.entries[{index}]"
            if not isinstance(entry, dict):
                fail("OBJECT", loc, "expected a reward object")
                continue
            if "probability" in entry or "table" in entry:
                fail("MODE", loc, "nested or independent roll fields require audit.cjs")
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


def report_number(value):
    """Avoid emitting infinity or silently rounding a positive chance to zero."""
    result = float(value)
    if not math.isfinite(result) or (value and not result):
        raise OverflowError
    return result


def analyze(items, tables, draws=0, seed=None):
    """Analyze validated tables. Each draw selects one entry with replacement."""
    prices = {row["id"]: row.get("price") for row in items}
    rng = random.Random(seed)
    reports = []
    for table in tables:
        entries = table["entries"]
        # Turn decimal weights into integer tickets to avoid losing small weights
        # when accumulating values of very different magnitudes.
        weights = [Fraction(str(row["weight"])) for row in entries]
        scale = math.lcm(*(w.denominator for w in weights))
        tickets = [int(w * scale) for w in weights]
        limits = list(accumulate(tickets))
        total = limits[-1]
        hits = [0] * len(entries)
        for _ in range(draws):
            hits[bisect_right(limits, rng.randrange(total))] += 1

        stats = {}
        for row, weight, hit in zip(entries, tickets, hits):
            key = row["item"]
            count = row.get("count", 1)
            item = stats.setdefault(key, dict(weight=0, weighted_units=0, hits=0, units=0))
            item["weight"] += weight
            item["weighted_units"] += weight * count
            item["hits"] += hit
            item["units"] += hit * count

        rewards = []
        missing = []
        expected = observed = Fraction(0)
        for key, values in stats.items():
            units = Fraction(values["weighted_units"], total)
            price = prices[key]
            if price is None:
                missing.append(key)
            else:
                expected += units * Fraction(str(price))
                observed += values["units"] * Fraction(str(price))
            reward = dict(item=key, probability=report_number(Fraction(values["weight"], total)),
                          expected_units=report_number(units))
            if draws:
                reward.update(hits=values["hits"], units=values["units"],
                              frequency=values["hits"] / draws)
            rewards.append(reward)
        result = dict(table=table["id"], rewards=rewards, missing_prices=missing,
                      expected_value=None if missing else report_number(expected))
        if draws:
            result.update(draws=draws, mean_value=None if missing else report_number(observed / draws))
        reports.append(result)
    return reports


def show_analysis(reports):
    def value(number):
        return "N/A" if number is None else f"{number:.8g}"

    for report in reports:
        print(f"\n[{report['table']}] Expected value per draw: {value(report['expected_value'])}")
        if report["missing_prices"]:
            print("Missing prices:", ", ".join(report["missing_prices"]))
        if "draws" in report:
            print(f"{report['draws']} draws | Mean value: {value(report['mean_value'])}")
        for row in report["rewards"]:
            line = (f"  {row['item']}: {100 * row['probability']:.7g}%"
                    f" | units/draw: {row['expected_units']:.7g}")
            if "hits" in row:
                line += (f" | observed: {100 * row['frequency']:.7g}%"
                         f" ({row['hits']} hits, {row['units']} units)")
            print(line)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--version", action="version", version=VERSION)
    parser.add_argument("items", type=Path)
    parser.add_argument("tables", type=Path)
    parser.add_argument("--json", action="store_true", help="machine-readable report")
    parser.add_argument("--analyze", action="store_true", help="show probabilities and expected values")
    parser.add_argument("--simulate", type=int, metavar="N", help="draw N times per table (includes analysis)")
    parser.add_argument("--seed", type=int, help="repeat a simulation with this integer seed")
    args = parser.parse_args(argv)
    if args.simulate is not None and args.simulate < 1:
        parser.error("--simulate requires a positive integer")
    if args.seed is not None and not args.simulate:
        parser.error("--seed requires --simulate")
    reports = None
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
        if not errors and (args.analyze or args.simulate):
            try:
                reports = analyze(*inputs, draws=args.simulate or 0, seed=args.seed)
            except OverflowError:
                errors.append(dict(code="RANGE", path="tables",
                                   message="analysis result outside supported numeric range"))
        status = int(bool(errors))
    if args.json:
        payload = dict(version=VERSION, errors=errors)
        if reports is not None:
            payload["analysis"] = reports
        print(json.dumps(payload, allow_nan=False))
    else:
        for issue in errors:
            print("{code} {path}: {message}".format(**issue))
        print(f"{len(errors)} error(s)" if errors else
              f"OK: {len(inputs[0])} items, {len(inputs[1])} tables")
        if reports is not None:
            show_analysis(reports)
    return status


if __name__ == "__main__":
    sys.exit(main())
