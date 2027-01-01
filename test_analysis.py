import io
import json
from contextlib import redirect_stdout, redirect_stderr
from pathlib import Path
import unittest

from lootlint import analyze, main, read


class AnalysisTests(unittest.TestCase):
    def setUp(self):
        self.items = read(Path("examples/good/items.json"))
        self.tables = read(Path("examples/good/tables.json"))
        self.entries = self.tables[0]["entries"]

    def result(self, draws=0):
        return analyze(self.items, self.tables, draws, 42)[0]

    def test_expected_value(self):
        r = self.result()
        self.assertEqual(r["expected_value"], 75)
        self.assertEqual([i["probability"] for i in r["rewards"]], [0.25, 0.75])
        self.assertEqual([i["expected_units"] for i in r["rewards"]], [0.25, 1.5])
        self.assertNotIn("draws", r)

    def test_duplicate_rewards(self):
        self.entries[0]["item"] = "wrench"
        r = self.result(100)
        self.assertEqual(len(r["rewards"]), 1)
        item = r["rewards"][0]
        self.assertEqual(item["probability"], 1)
        self.assertEqual(item["hits"], 100)
        self.assertEqual(item["expected_units"], 1.75)
        self.assertEqual(r["expected_value"], 52.5)
        self.assertEqual(r["mean_value"], item["units"] * 30 / 100)

    def test_decimal_weights(self):
        self.entries[0]["weight"] = 0.1
        self.entries[1]["weight"] = 0.3
        self.assertEqual(self.result()["expected_value"], 75)

    def test_fractional_price(self):
        self.items[0]["price"] = 0.1
        self.items[1]["price"] = 0.2
        self.assertEqual(self.result()["expected_value"], 0.325)

    def test_missing_price(self):
        del self.items[0]["price"]
        r = self.result(20)
        self.assertIsNone(r["expected_value"])
        self.assertIsNone(r["mean_value"])
        self.assertEqual(r["missing_prices"], ["radio"])
        self.assertEqual(sum(i["hits"] for i in r["rewards"]), 20)

    def test_zero_price_and_unused_item(self):
        self.items[0]["price"] = 0
        self.items.append(dict(id="unused"))
        self.assertEqual(self.result()["expected_value"], 45)

    def test_multiple_tables(self):
        self.tables.append(dict(id="bonus", entries=[self.entries[1]]))
        for r in analyze(self.items, self.tables, 120, 42):
            self.assertEqual(sum(i["hits"] for i in r["rewards"]), 120)
            self.assertAlmostEqual(sum(i["frequency"] for i in r["rewards"]), 1)
            if r["table"] == "bonus":
                self.assertEqual(r["mean_value"], 60)
                self.assertEqual(r["rewards"][0]["units"], 240)

    def test_repeatable_simulation(self):
        self.assertEqual(self.result(500), self.result(500))
        r = self.result(10000)
        self.assertAlmostEqual(r["mean_value"], 75, delta=2)
        self.assertAlmostEqual(r["rewards"][0]["frequency"], 0.25, delta=0.03)

    def test_large_weights(self):
        for entry in self.entries:
            entry["weight"] = 1e308
        self.assertEqual(self.result()["expected_value"], 90)

    def test_out_of_range(self):
        self.items[1]["price"] = 1e308
        self.entries[1]["count"] = 100
        with self.assertRaises(OverflowError):
            self.result()

    def cli(self, *args, folder="good", status=0):
        with redirect_stdout(io.StringIO()) as output:
            code = main([f"examples/{folder}/items.json", f"examples/{folder}/tables.json", *args])
        self.assertEqual(code, status)
        return output.getvalue()

    def test_default_cli(self):
        self.assertEqual(set(json.loads(self.cli("--json"))), {"version", "errors"})

    def test_json_simulation(self):
        result = json.loads(self.cli("--json", "--simulate", "100", "--seed", "42"))
        self.assertEqual(result["analysis"], [self.result(100)])

    def test_text_analysis(self):
        self.assertIn("Expected value per draw: 75", self.cli("--analyze"))
        self.assertIn("100 draws", self.cli("--simulate", "100"))

    def test_invalid_input_blocks_analysis(self):
        result = json.loads(self.cli("--json", "--simulate", "1", folder="broken", status=1))
        self.assertNotIn("analysis", result)
        self.assertEqual(len(result["errors"]), 5)

    def test_invalid_arguments(self):
        for pair in [("--seed", "42"), ("--simulate", "0"), ("--simulate", "-1"),
                     ("--simulate", "1.5")]:
            with self.subTest(pair=pair), redirect_stderr(io.StringIO()), self.assertRaises(SystemExit) as err:
                self.cli(*pair)
            self.assertEqual(err.exception.code, 2)
