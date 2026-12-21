"""Independent, exhaustive check of the shipped BANKING77 fixture (Python 3.10+)."""
import csv
import gzip
import hashlib
import io
import json
import re
import subprocess
import unicodedata
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PIN = "57ec275d8078af65b7731c2a98be812d844a6d6b"
DIGESTS = [
    "b06e26ac675513959a63135f11b94ea7786ed02da65db93a5650d8838cbc664b",
    "d12d6e3bc4c3103966ae786dc435913c0c563dfa328f5a3646d0e62cfeeb474d",
]


def read(text, digest):
    assert hashlib.sha256(text.encode()).hexdigest() == digest
    for n, row in enumerate(csv.DictReader(io.StringIO(text, newline="")), 1):
        raw = row["text"]
        norm = re.sub(r"\s+", " ", unicodedata.normalize("NFKC", raw).lower()).strip()
        assert norm
        grams = {norm[i:i+3] for i in range(len(norm)-2)} or {norm}
        yield n, raw, norm, grams, row["category"].strip()


def main():
    fixture = json.loads(gzip.decompress((ROOT / "src/banking77.gz").read_bytes()))
    train, test = [list(read(s, h)) for s, h in zip(fixture, DIGESTS, strict=True)]
    assert (len(train), len(test)) == (10003, 3080)
    expected = []
    checked = 0
    # Intentionally no prefix, size or candidate filters.
    for b, raw_b, norm_b, y, label_b in test:
        for a, raw_a, norm_a, x, label_a in train:
            checked += 1
            shared = len(x.intersection(y))
            union = len(x) + len(y) - shared
            if shared * 100 < 60 * union:
                continue
            kind = "literal" if raw_a == raw_b else "normalized" if norm_a == norm_b else "similar"
            expected.append(dict(train=a, test=b, kind=kind, shared=shared, union=union,
                                 labelDiff=bool(label_a and label_b and label_a != label_b)))
    actual = json.loads(subprocess.check_output(
        ["node", "src/cli.mjs", "--demo", "--threshold", "60", "--json"], cwd=ROOT
    ))
    def canonical(rows):
        return sorted(rows, key=lambda pair: (pair["test"], pair["train"]))
    assert canonical(actual["matches"]) == canonical(expected), "Engine and reference differ"
    print(f"Matched every field for {len(expected):,} pairs from {checked:,} comparisons.")
    print("floor  unique test rows  matching pairs  label differences")
    for p in (60, 70, 75, 80, 85, 90, 95, 100):
        hits = [r for r in expected if r["shared"]*100 >= p*r["union"]]
        kinds = Counter(r["kind"] for r in hits)
        print(f'{p:>4}% {len({r["test"] for r in hits}):>17} {len(hits):>15} '
              f'{len({r["test"] for r in hits if r["labelDiff"]}):>18}   {dict(kinds)}')


if __name__ == "__main__":
    main()
