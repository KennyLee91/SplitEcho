# How the audit works

SplitEcho compares a designated text field in every test record to a designated text field in the training split. It answers a limited question about lexical overlap. It cannot determine the cause of a match or its effect on a trained model.

## One score, three classes

1. Retain the parsed text field for literal comparison. Keep the original one-based record number, excluding a CSV or TSV header, even when an earlier record is skipped.
2. Apply Unicode NFKC, JavaScript `toLowerCase()`, replace each run of JavaScript whitespace with one ASCII space and trim the result. Skip missing and blank text. Keep punctuation and diacritics.
3. Slide a window of three Unicode code points by one position. Take the set of distinct windows. A nonempty string with fewer than three code points contributes one token containing the whole string.
4. For each cross-split pair with sets A and B, let I be the size of their intersection and U be the size of their union. At integer percentage p, accept a pair exactly when `100 I ≥ p U`. The interface truncates displayed percentages below 100% to one decimal. The comparison itself uses integer arithmetic.
5. If parsed strings are identical, classify the pair as `literal`. Otherwise, equal normalized strings give `normalized`. All other accepted pairs are `similar`, even if the sets are equal.

Each test row contributes once to its strongest class. Within a class, prefer the highest score, then the earliest training record. The queue is sorted by best score and then test record number. The dropdown and full export retain every accepted pair. The curve counts unique test rows per threshold using a suffix sum of the best-score histogram.

A separate `labelDiff` flag is true when two labels are nonempty after trimming and differ, case sensitively. A row's label filter is true when **any** qualifying pair differs. Missing labels never trigger that filter. The label filter and text search can focus a pair other than the best match. The summary remains the whole audit at the current threshold.

The highlighted diff uses a word-level longest common subsequence. Punctuation and whitespace participate. For a large token product it falls back to common prefixes and suffixes. The visual alignment never enters the similarity score. Click a score to see up to 120 windows per group, with spaces marked by a middle dot.

## Why the index preserves qualifying pairs

[engine.ts](../src/engine.ts) assigns each distinct trigram an integer ID. All sets use one total order, increasing by document frequency with ID as a tie-breaker. This makes postings for rare trigrams useful early in a search.

For a set of size n and threshold fraction t, index the first `n − ceil(t n) + 1` sorted entries. A match must share at least `ceil(t n)` entries with that set because the union contains at least n entries. Consequently its first common entry must occur in that prefix. The same argument applies to the other set, and their first common entry is the same under the shared ordering. Therefore a qualifying pair reaches the candidate list even at an exact threshold boundary.

The engine indexes the training prefixes and probes with each test prefix. It visits each candidate at most once per test row after de-duplication. It skips a candidate if `100 min(|A|, |B|) < p max(|A|, |B|)`. A two-pointer scan counts the common entries. It stops early if the largest attainable intersection is below `ceil(p (|A| + |B|) / (100 + p))`. Every retained pair still passes the exact integer test.

Let V be the vocabulary size, S the total number of entries across all sets, P the number of posting-list visits and R the number of output pairs. Ranking costs O(V log V), followed by the sum of individual set sorting costs. Search costs O(P) plus the sum of the two input set lengths over candidates verified, then O(R log R) for ordering. Index, encoded sets and output use O(V + S + R) space in addition to the texts. Repetitive inputs can approach all-pairs behavior. Hard limits stop a scan with an error instead of presenting a partial result.

The method uses the established prefix-filtering principle in [Xiao et al., 2008](https://archives.iw3c2.org/www2008/papers/pdf/p131-xiaoA.pdf). The implementation does not require a probabilistic candidate sampler.

## Reproduce the BANKING77 example

The sample is a lossless package of [train.csv](https://github.com/PolyAI-LDN/task-specific-datasets/blob/57ec275d8078af65b7731c2a98be812d844a6d6b/banking_data/train.csv) and [test.csv](https://github.com/PolyAI-LDN/task-specific-datasets/blob/57ec275d8078af65b7731c2a98be812d844a6d6b/banking_data/test.csv) by PolyAI Limited. [Attribution and license](../NOTICE.md). Both the build and the Python reference verify the uncompressed contents. Fields are `text` and `category`. No rows were skipped.

| Input | SHA-256 of original CSV |
| --- | --- |
| train | `b06e26ac675513959a63135f11b94ea7786ed02da65db93a5650d8838cbc664b` |
| test | `d12d6e3bc4c3103966ae786dc435913c0c563dfa328f5a3646d0e62cfeeb474d` |

| Threshold | Test rows | Pairs | Test rows with a label difference |
| ---: | ---: | ---: | ---: |
| 60% | 1,187 | 2,666 | 178 |
| 70% | 634 | 944 | 48 |
| 75% | 421 | 541 | 29 |
| 80% | 242 | 293 | 13 |
| 85% | 108 | 118 | 5 |
| 90% | 35 | 38 | 0 |
| 95% | 13 | 13 | 0 |
| 100% | 9 | 9 | 0 |

With 10,003 × 3,080 input records, the browser's 60% floor sends 3,437,398 of 30,809,240 combinations to intersection verification. This is a candidate count, independent of machine timing. The [Python reference](../test/reference.py) uses standard-library CSV parsing, normalization and all 30,809,240 set intersections. At 60%, it checks all 2,666 output pairs field by field against the TypeScript CLI. Every higher integer cutoff can be recovered from those fractions. These counts establish agreement on this input and metric. They do not estimate the precision or recall of leakage detection.

| Try it | What to inspect |
| --- | --- |
| [Test 555](https://kennylee91.github.io/SplitEcho/?lang=en&t=100&row=555) | A leading newline in training record 1723 disappears during normalization. |
| [Test 898](https://kennylee91.github.io/SplitEcho/?lang=en&t=100&row=898) | A word swap preserves all 39 distinct trigrams. |
| [Test 2965](https://kennylee91.github.io/SplitEcho/?lang=en&t=100&row=2965) | Repeating a word leaves all 32 distinct trigrams intact after normalization. |
| [Test 1673](https://kennylee91.github.io/SplitEcho/?lang=en&t=85&row=1673) | A singular/plural change accompanies different intent labels. The pair shares 19 of 22 windows. |

## Command line

Run the [single-file CLI](https://github.com/KennyLee91/SplitEcho/releases/latest/download/splitecho.mjs) with Node.js 24+. In a source checkout use `node src/cli.mjs`. Both use the same parser and engine as the viewer. The CLI starts the join at the selected percentage, while the viewer computes at 60% to support immediate slider updates.

```sh
node splitecho.mjs --help
node splitecho.mjs --demo --threshold 100 --json
node splitecho.mjs train.tsv test.jsonl --train-text prompt --test-text input --label - --threshold 90
node splitecho.mjs train.csv test.csv --text text --label category --fail-on normalized --json > report.json
```

- `--format` chooses `auto`, `csv`, `tsv`, `jsonl` or `lines`. Use `--train-format` or `--test-format` for overrides. Likewise use `--text` and `--label` or their per-split variants. A label of `-` disables label comparison. Specify the fields explicitly for repeatable CI checks.
- `--threshold` accepts integers 60–100, inclusive. Default 85. `--fail-on literal` triggers on exact overlap, `normalized` includes exact and normalized, `similar` includes every accepted pair, and `label-diff` checks for a comparable label disagreement. A threshold is a review choice, not a universal standard.
- Exit 0 on successful completion without a triggered gate, 1 on a triggered gate and 2 on failure. Parse JSON only on exit 0 or 1. Text mode prints the selected columns to standard error. JSON mode omits column names.
- JSON schema `splitecho/v1` contains `thresholdPercent`, `method`, `trainRows`, `testRows`, `skipped`, `counts` and `matches`. Match fields are `test`, `train`, `kind`, `shared`, `union` and `labelDiff`. The viewer adds a human `flagged` boolean per pair. Top-level `counts.flagged` counts machine-selected test rows. The human flag is independent.

## Input and privacy

The extension asks for temporary access to the active tab, scripting for selected text and storage for two in-memory slots. The optional public-file action recognizes GitHub blob URLs ending in .csv, .tsv, .txt, .jsonl or .ndjson. It requests the corresponding path on raw.githubusercontent.com without cookies, query strings or a referrer. Fetching reveals the requested path to that host. Redirects and private-file credentials are unsupported. Use local import for nonpublic data. A capture is limited to 1,500,000 UTF-8 bytes.

Clearing the slots does not remove a copy already open in a viewer tab. Close that tab when done. The standalone viewer and local analysis do not upload input or include analytics. Loading the hosted page itself contacts GitHub Pages. The offline HTML embeds the code and sample. Export files contain row references and derived metadata. Review those before sharing.

- Up to 6 MiB, 50,000 records and 256 fields per side. Inputs must be UTF-8. Delimited files require unique nonblank headers, accept escaped quotes and embedded newlines, and reject ragged records. Plain text is one physical line per record.
- JSONL uses one object per line. Top-level scalar values become strings. Null, missing and nested fields have no text value. Use JSON strings for identifiers and long numbers to preserve formatting and precision. Review auto-selected columns and skipped counts.
- Combined normalized text is limited to 3,000,000 UTF-16 units and a single normalized text to 16,384. A scan stops above 50,000,000 posting visits or 250,000 qualifying pairs. If batching, compare every train batch against every test batch and deduplicate test IDs before aggregating.
- Unicode normalization can erase meaningful differences in code, identifiers and multilingual data. This method does not look for semantic or entity-level duplicates. Labels can differ legitimately.

## Build and test

Use Node.js 24+ and `npm ci`. The optional reference requires Python 3.10+ and uses only the standard library. On Windows the browser suite defaults to installed Edge. Elsewhere install the matching browser via `npx playwright-core install chromium`. A recent Chromium build supporting DevTools `Extensions.triggerAction` is required for the toolbar tests. The tests use an isolated temporary profile and load only the extracted ZIP.

| Command | Check |
| --- | --- |
| `npm test` | TypeScript, deterministic build, 2,500 seeded split pairs against exhaustive search, input and CLI tests, regression counts and curve |
| `npm run test:edge` | ZIP, toolbar actions, two selections, import, filtering, flags, downloaded reports, no HTTP requests during local use, responsive layouts and axe checks |
| `npm run test:live` | Fetch the two pinned GitHub files via the actual extension popup in a temporary browser, then compare the full splits |
| `python test/reference.py` | Independent full-data reference comparison |
| `npm run media` | Regenerate the walkthrough, still images and preview card from the same sample |

`npm run build` writes the unpacked extension to `dist/`, the three release artifacts to the repository root and a self-contained viewer to `docs/index.html`. The optional browser and media checks do not use your normal browser profile.
