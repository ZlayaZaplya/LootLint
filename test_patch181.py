import unittest
import tempfile
from pathlib import Path
from lootlint import read, validate

class Patch(unittest.TestCase):
    def test_unsupported_roll_semantics(self):
        for t in [dict(mode="collection"),dict(mode="unknown")]:
            self.assertTrue(validate([dict(id="x")],[dict(id="t",entries=[dict(item="x",weight=1)],**t)]))
        for extra in [dict(table="child"),dict(probability=0.4)]:
            self.assertTrue(validate([dict(id="x")],[dict(id="t",entries=[dict(item="x",weight=1,**extra)])]))

    def test_json_decimal_range(self):
        with tempfile.TemporaryDirectory() as tmp:
            f=Path(tmp)/"prices.json"
            for bad in ["1e-400","1e400"]:
                f.write_text("["+bad+"]")
                with self.assertRaises(ValueError):
                    read(f)
            f.write_text('[0e-400,"1e-400"]')
            self.assertEqual(read(f),[0,"1e-400"])
