#!/usr/bin/env bash
# Runs the annealer (anneal.c, from the kill-test) for every n and mode, several seeds, serially.
# Output: one block per hit in $OUT/raw.txt ("<mode> <n> <seed>" then n lines of faces 0..18; build-sets.mjs adds 1).
#   strongest: every edge >= T/36 one die (T=21 for n=3, 24 for n>=4), no reversal asked.
#   flips: every edge >= 21/36 one die, and two dice each reverse it by >= 120/1296.
# usage: bash tools/search/run.sh <out dir> [seeds per case] [seconds per try]
set -u
OUT=$1; K=${2:-8}; LIM=${3:-20}
BIN=$OUT/anneal; cc -O2 -o "$BIN" "$(dirname "$0")/anneal.c" -lm
: > "$OUT/raw.txt"
for n in 3 4 5 6 7 8; do
  for mode in strongest flips; do
    for s in $(seq 1 "$K"); do
      if [ $mode = strongest ]; then T=$([ $n = 3 ] && echo 21 || echo 24); r=$("$BIN" $n $T 0 "$LIM" $s)
      else r=$("$BIN" $n 21 1 "$LIM" $s 120); fi
      if [ "${r%% *}" = FOUND ]; then { echo "$mode $n $s"; echo "$r" | tail -n +2; } >> "$OUT/raw.txt"; fi
      echo "$mode n=$n seed=$s ${r%%$'\n'*}"
    done
  done
done
echo ALLDONE
