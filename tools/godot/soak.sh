#!/bin/bash
# Plays whole matches over the network without a screen: a server, and robots at the keys of as many clients, all on this machine.
#   tools/godot/soak.sh [--mode hp,snd,ctrl,tdm] [--clients 2] [--limit n] [--minutes 1] [--bots 8] [--best 1]
#                       [--lag ms] [--jitter ms] [--loss percent]   a bad line for every client: `lag` there and back, the others each way
#                       [--far 0.25] [--often 2]                     how far and how often a client may be put right, per 1000 steps
#                       [--patience seconds]                         for the whole of it
# Several modes are played at the same time, each with a server of its own. It fails if
#   a program prints an error or does not end by itself,
#   a client loses the connection,
#   a client has another score than the server, in what it was told at the end or in what it saw,
#   a client heard of more or fewer deaths than there are in the table,
#   the place of a client's own player was put right by more than `far` metres more than `often` times in 1000 steps.
# What every program said is in ~/.cache/slamtastic-godot/soak/<mode>/.
cd "$(dirname "$0")/../../godot" || exit 2
GODOT=${GODOT:-godot}
out=${SOAK_OUT:-$HOME/.cache/slamtastic-godot/soak}
modes=hp; clients=2; minutes=1; limit=; bots=8; best=1; far=0.25; often=2; patience=; line=()
while [ $# -gt 0 ]; do
  [ $# -ge 2 ] || { echo "$1 needs a value"; exit 2; }
  case $1 in
    --mode) modes=${2//,/ } ;;
    --clients) clients=$2 ;;
    --limit) limit=$2 ;;
    --minutes) minutes=$2 ;;
    --bots) bots=$2 ;;
    --best) best=$2 ;;
    --far) far=$2 ;;
    --often) often=$2 ;;
    --patience) patience=$2 ;;
    --lag|--jitter|--loss) line+=("$1" "$2") ;;
    *) echo "I do not understand $1"; exit 2 ;;
  esac
  shift 2
done
# The clock of Hardpoint stands while one side has the hill for itself, and a match in rounds has none.
: "${patience:=$((minutes * 300 * best + 180))}"

if [ -z "$NOIMPORT" ]; then
  timeout 600 "$GODOT" --headless --path . --import >/dev/null 2>&1 || { echo "import failed"; exit 2; }
fi

one() {
  local mode=$1 dir="$out/$1" port=$((RANDOM % 20000 + 30000)) pids=() bad=0 n
  mkdir -p "$dir"; rm -f "$dir"/*.log
  timeout "$patience" "$GODOT" --headless --path . -- --server --port "$port" --mode "$mode" --best "$best" --bots "$bots" --minutes "$minutes" ${limit:+--limit "$limit"} --ready all >"$dir/server.log" 2>&1 &
  local server=$!
  for _ in $(seq 100); do grep -q "server on port" "$dir/server.log" && break; sleep 0.3; done
  for n in $(seq "$clients"); do
    timeout "$patience" "$GODOT" --headless --path . res://game/play_demo.tscn -- --robot --tell --join "127.0.0.1:$port" --name "Robot$n" --people "$clients" \
      --gun $(((n - 1) % 2)) --far "$far" --games "$best" "${line[@]}" >"$dir/client$n.log" 2>&1 &
    pids+=($!)
  done
  n=0
  for p in "${pids[@]}"; do
    n=$((n + 1))
    wait "$p"; code=$?
    [ $code = 0 ] || { echo "$mode: client $n ended with $code ($([ $code = 124 ] && echo "out of patience" || tail -1 "$dir/client$n.log"))"; bad=1; }
  done
  kill "$server" 2>/dev/null; wait "$server" 2>/dev/null
  # What scripts keep in static variables is still there when Godot counts at the very end.
  grep -E "SCRIPT ERROR|Parse Error|^ERROR" "$dir"/*.log | grep -v " at exit" | head -8 | tee "$dir/errors"
  [ -s "$dir/errors" ] && bad=1
  python3 - "$mode" "$dir" "$clients" "$often" <<'PY' || bad=1
import json, re, sys
mode, dir, clients, often = sys.argv[1], sys.argv[2], int(sys.argv[3]), float(sys.argv[4])
games = [(int(m[1]), int(m[2])) for m in re.finditer(r"(\d+):(\d+) \D*, games \d+:\d+", open(f"{dir}/server.log").read())]
bad = []
if not games:
    bad.append("the server never finished a game")
for n in range(1, clients + 1):
    said = [json.loads(l[7:]) for l in open(f"{dir}/client{n}.log") if l.startswith("CLIENT {")]
    if len(said) != len(games):
        bad.append(f"client {n} finished {len(said)} games and the server {len(games)}")
    for g, c in zip(games, said):
        for what in ("score", "said"):
            if tuple(int(x) for x in c[what]) != g:
                bad.append(f"client {n}: {what} {c[what]}, the server has {g}")
        if c["deaths_told"] != c["deaths"]:
            bad.append(f"client {n} heard of {c['deaths_told']} deaths, there were {c['deaths']}")
        rate = c["far_fixes"] * 1000 / max(1, c["steps"])
        if rate > often:
            bad.append(f"client {n} was put right too far {c['far_fixes']} times in {c['steps']} steps")
        print(f"{mode}: client {n} {g[0]}:{g[1]}, {c['steps']} steps, put right {c['fixes']} times, {c['far_fixes']} of them far, {c['most']} m at most, ping {c['ping']}, {c['kills']} kills, {c['deaths']} deaths in all, {c['lost']} packets lost")
for b in bad:
    print(f"{mode}: FAILED: {b}")
sys.exit(1 if bad else 0)
PY
  [ $bad = 0 ] && echo "$mode: ok" || echo "$mode: failed, see $dir"
  return $bad
}

trap 'kill $(jobs -p) 2>/dev/null' INT TERM
all=()
for mode in $modes; do one "$mode" & all+=($!); done
code=0
for p in "${all[@]}"; do wait "$p" || code=1; done
exit $code
