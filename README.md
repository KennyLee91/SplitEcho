<h1 align="center"><img src="docs/mark.svg" width="40" height="40" align="absmiddle" alt=""> SplitEcho</h1>

<p align="center"><strong>Which test examples look like your training data?</strong><br>
Compare text across splits, inspect the differences and export row-level evidence. Runs locally in your browser or CI.</p>

<p align="center"><a href="https://kennylee91.github.io/SplitEcho/?lang=en&amp;t=85&amp;row=898"><b>Try the live demo</b></a> ·
<a href="https://github.com/KennyLee91/SplitEcho/releases/latest/download/SplitEcho.zip"><b>Get the extension</b></a> ·
<a href="#install-in-chrome-or-edge">Install</a> · <a href="#run-in-ci">CLI</a> · <a href="docs/guide-zh.md">简体中文</a></p>

[![SplitEcho finds 108 test rows, raises the threshold to 100%, explains a word swap and flags a pair with different labels](docs/demo.gif)](https://kennylee91.github.io/SplitEcho/?lang=en&t=85&row=898)

<sub>Recorded in Edge using the [BANKING77](https://github.com/PolyAI-LDN/task-specific-datasets/tree/57ec275d8078af65b7731c2a98be812d844a6d6b/banking_data) train and test files. © PolyAI Limited, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Still image](docs/preview.png) · [Attribution](NOTICE.md)</sub>

## A perfect score can hide a word swap

[Open test row 898](https://kennylee91.github.io/SplitEcho/?lang=en&t=100&row=898) and click **100%**. One question puts *currencies* before *cards*. The other reverses them. Both produce the same 39 distinct three-character windows. A set loses order and repetition, which is why SplitEcho keeps **Exact**, **Normalized** and **Similar** separate.

Across the 10,003 training and 3,080 test records in that snapshot, zero test texts matched literally. Seven matched after normalization. The rest of the review queue depends on the threshold.

| Minimum trigram Jaccard | Test rows to review | Matching pairs | Test rows with a differing label |
| ---: | ---: | ---: | ---: |
| [85%](https://kennylee91.github.io/SplitEcho/?lang=en&t=85&row=1673) | 108 | 118 | 5 |
| [90%](https://kennylee91.github.io/SplitEcho/?lang=en&t=90&row=2965) | 35 | 38 | 0 |
| [100%](https://kennylee91.github.io/SplitEcho/?lang=en&t=100&row=898) | 9 | 9 | 0 |

These are candidates for review. Shared phrasing, boilerplate and valid distinctions in intent can all generate matches. Overlap alone cannot establish leakage, mislabeling or inflated performance.

## Install in Chrome or Edge

1. Download [SplitEcho.zip](https://github.com/KennyLee91/SplitEcho/releases/latest/download/SplitEcho.zip) and extract it. GitHub's automatic source archives require a build.
2. On Chrome or Edge 116+, open `chrome://extensions` or `edge://extensions`, enable **Developer mode**, choose **Load unpacked** and select the extracted folder containing `manifest.json`.
3. Open [train.csv](https://github.com/PolyAI-LDN/task-specific-datasets/blob/57ec275d8078af65b7731c2a98be812d844a6d6b/banking_data/train.csv). Click the extension and choose **Use as Train** under the filename. Repeat with [test.csv](https://github.com/PolyAI-LDN/task-specific-datasets/blob/57ec275d8078af65b7731c2a98be812d844a6d6b/banking_data/test.csv) and **Use as Test**. Choose **Compare splits**, verify the selected columns and compare.

You can also select lines on ordinary web pages and capture each selection. Clear a staged input with **×**. For a private file, use **Open local files**.

**No installation needed** · [Open the viewer](https://kennylee91.github.io/SplitEcho/) or save [SplitEcho.html](https://github.com/KennyLee91/SplitEcho/releases/latest/download/SplitEcho.html) and open it offline. Choose **Import data** to paste text or drop two files. Each side can use a different format and column mapping.

## Review your own data

- Import UTF-8 CSV or TSV with a header, flat JSONL, or plain text with one record per line. Confirm the detected text column and optional label. Numbers start at 1 after the header. Missing and blank texts are counted and skipped.
- Drag the curve to change the cutoff from 60% to 100%. Each test row counts once. A dropdown lists additional training matches. **Label differs** checks all qualifying pairs with two nonblank labels.
- Search for text or `#1673`. Use <kbd>J</kbd> and <kbd>K</kbd> to navigate and <kbd>F</kbd> to flag a pair. Click its score to inspect the shared and unique trigrams.
- **Export** writes JSON or CSV with record numbers, exact score fractions, match types, label-difference indicators and flags. The files omit source text, filenames and label values. Export flags before changing inputs or closing the tab.

## Run in CI

Download [splitecho.mjs](https://github.com/KennyLee91/SplitEcho/releases/latest/download/splitecho.mjs). Use Node.js 24+ with no additional packages.

```sh
node splitecho.mjs --demo --threshold 85
node splitecho.mjs train.csv test.jsonl --train-text text --test-text question --label - --json > audit.json
node splitecho.mjs train.csv test.csv --text text --fail-on normalized
```

The last command exits 1 for literal or normalized overlap. Use `--fail-on similar` for any match at the chosen cutoff or `--fail-on label-diff` for differing labels. Exit 2 means the scan failed. [CLI options and report schema](docs/method.md#command-line).

## Privacy and scope

The extension requests `activeTab`, `scripting` and `storage`. It reads selected text only on request. The public GitHub button fetches that file from `raw.githubusercontent.com` without cookies, query strings or a referrer. Staged inputs stay in browser session storage until cleared or the session ends. Local analysis uses a Web Worker with no analytics, account or model API. [Details and limits](docs/method.md#input-and-privacy).

This is a lexical comparison. It can miss paraphrases, related people or documents, copied answers in other fields, and translated text. It never removes rows. Review the split policy and the underlying data before acting.

## Verify the implementation

The indexed join matched an independent Python scan of **30,809,240** train–test combinations on BANKING77. All 2,666 qualifying pairs at the 60% scan floor agreed on row IDs, class, label difference and intersection/union sizes. [Method, bounds and reproduction](docs/method.md).

```sh
npm ci
npm test
npm run test:edge
npm run test:live
python test/reference.py
```

The browser tests use a disposable Edge profile on Windows or a recent Playwright Chromium build elsewhere. Only the live test contacts GitHub. [Found an unexpected match?](https://github.com/KennyLee91/SplitEcho/issues/new) Please share a small synthetic example, the selected columns and the threshold. Keep private records out of issues.
