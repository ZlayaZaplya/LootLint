# Browser simulator

Open simulator.html from the extracted archive in a modern browser. The page has no external dependencies. It starts with a fictional five-item chest worth 59.6 per draw on average. Use the language switch to change between English and Russian.

## Data

Select a saved project (an object containing items and tables) or both JSON files at once, in either order. The [CLI reference](reference.md) describes the two arrays. Each file can be up to 2 MB. Use the CLI for YAML, very large catalogs and duplicate JSON key detection. The browser uses JSON.parse, which retains only the last occurrence of a repeated key.

The editor checks every table. Renaming a unique item updates its references. Deleting a referenced item requires fixing the affected rewards before simulation. Prices are optional. Missing prices leave the mean and expected value blank. An explicit zero price is valid.

Save project downloads both arrays in one file. Use the JSON button in each editor tab to download separate CLI inputs. Report downloads the active table's probabilities and observed counts. Save before closing the page. Editing or switching tables clears the current simulation.

## Reproducibility

Each opening selects one entry with replacement. A simulation runs on the selected table only. Stop keeps the sample accumulated so far. The seed is an unsigned 32-bit integer. Browser sampling uses Mulberry32 and JavaScript floating-point arithmetic. The same seed reproduces a browser run with the same ordered inputs. Python uses a different generator and integer tickets. Compare expected values and probabilities across platforms, not draw sequences. Use the CLI for very small probabilities and large numbers.

## Hosting

For GitHub Pages select Settings → Pages → Deploy from a branch → main → /docs, then save. The entry point is index.html. The flat simulator is at simulator.html. This step is separate from uploading the source.

## Tests

From the repository root, run `node --test test_web.cjs` with Node.js 22 or newer. These tests run the page script against a lightweight DOM substitute. For a manual check, run the demo, switch languages, import the garage example and verify 25% radio, 75% wrench and expected value 75. Save the project, reopen it and compare both tables.
