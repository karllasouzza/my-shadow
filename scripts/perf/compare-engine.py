#!/usr/bin/env python3
"""compare-engine.py EVIDENCE

Fails when llama.rn 0.13.0 (lines "b speed") reads or writes over 5% slower
than 0.12.0-rc.9 (lines "a speed") in the median of the alternated rounds.
"""
import re
import sys
from statistics import median

rounds = {"a": [], "b": []}
with open(sys.argv[1], encoding="utf-8") as evidence:
    for line in evidence:
        found = re.match(r"([ab]) speed .*prefill_tps=([\d.]+) gen_tps=([\d.]+)", line)
        if found:
            rounds[found[1]].append((float(found[2]), float(found[3])))

if min(map(len, rounds.values())) < 3:
    sys.exit("São necessárias 3 rodadas de cada versão.")

failed = False
for index, name in enumerate(["leitura", "geração"]):
    old, new = (median(r[index] for r in rounds[v]) for v in "ab")
    print(f"{name}: {old} -> {new} tok/s ({new / old - 1:+.1%})")
    failed |= new < old * 0.95
sys.exit(failed)
