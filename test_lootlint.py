import io
import json
from pathlib import Path
import tempfile
import unittest
from contextlib import redirect_stdout
from importlib.util import find_spec

from lootlint import validate, read, main


class Tests(unittest.TestCase):
    def setUp(self):
        self.items = read(Path("examples/good/items.json"))
        self.tables = read(Path("examples/good/tables.json"))

    def codes(self):
        return [x["code"] for x in validate(self.items, self.tables)]

    def test_valid(self):
        self.assertEqual(self.codes(), [])

    def test_table_id(self):
        self.tables *= 2
        self.assertEqual(self.codes(), ["DUPLICATE"])

    def test_empty(self):
        self.tables[0]["entries"] = []
        self.assertEqual(self.codes(), ["EMPTY"])

    def test_types(self):
        self.tables[0]["entries"] = [dict(item=[], weight=True, count=1.5)]
        self.assertEqual(self.codes(), ["REF", "WEIGHT", "COUNT"])

    def test_price(self):
        for value in [True, None, -1, float("inf")]:
            self.items[0]["price"] = value
            self.assertEqual(self.codes(), ["PRICE"])

    def test_shapes(self):
        self.items = [None, {"id": " "}]
        self.tables = {}
        self.assertEqual(self.codes(), ["OBJECT", "ID", "LIST"])

    def test_json(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder, "items.json")
            for data in ['{"id":1,"id":2}', 'NaN', '[']:
                path.write_text(data)
                with self.assertRaises(ValueError):
                    read(path)

    @unittest.skipUnless(find_spec("yaml"), "optional YAML")
    def test_yaml(self):
        self.assertEqual(read(Path("examples/good/tables.yaml")), self.tables)
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder, "bad.yml")
            path.write_text("id: a\nid: b")
            with self.assertRaises(ValueError):
                read(path)

    def test_cli(self):
        for sample, status, codes in [
            ("good", 0, []),
            ("broken", 1, ["DUPLICATE", "PRICE", "UNKNOWN", "WEIGHT", "COUNT"]),
            ("missing", 2, ["INPUT"]),
        ]:
            with redirect_stdout(io.StringIO()) as output:
                root = "examples/" + sample + "/"
                self.assertEqual(main([root+"items.json", root+"tables.json", "--json"]), status)
            self.assertEqual([e["code"] for e in json.loads(output.getvalue())["errors"]], codes)
