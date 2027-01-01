class_name MatchSnapshot
extends RefCounted
## What one seat hears after one step of the match, as `MatchWire.read_snapshot` unpacks it. shared/net.ts `Snapshot`.
## How it lies on the wire, and how a client has to answer it, is at the top of wire.gd.

## The step this is the picture of. The same as `m.tick`.
var tick: int = 0
## The seat it is for.
var seat: int = 0
## The last of this seat's moves the server has made, how many more of them wait there, and how many it still waits for: the others see this seat as many steps further on.
var ack: int = 0
var queued: int = 0
var owed: int = 0
## The seat's own record as the rules have it, without the steps in `owed`. Moves made after `ack` are to be played again on top of it (`Slam.predict`).
var own: SlamPlayer = SlamPlayer.new()
## The match, word for word.
var m: SlamMatch = SlamMatch.new()
## Everybody as the others see them, by seat. `active` is 0 for an empty seat. `seen[seat]` is a copy of `own`. What is known of the others: see `MatchWire`, "Somebody else".
var seen: Array[SlamPlayer] = []
## What is in the air and what stands as smoke, in the places the rules have it. `on` is 0 for nothing.
var projs: Array[SlamProj] = []
## Everything that is told here, the oldest first. Most of it has been told before: use `fresh`.
var events: Array[SlamEvent] = []
## The number of each of those, which only ever goes up, and the step in which it happened.
var numbers: PackedInt64Array = []
var ticks: PackedInt64Array = []

func _init() -> void:
	for i in SlamK.SEATS:
		seen.append(SlamPlayer.new())
	for k in SlamK.NADES:
		projs.append(SlamProj.new())

## As if it were new, to be read into again. `own` and `m` are written over from end to end.
func empty() -> void:
	for p in seen:
		p.copy_from(_NOBODY)
	for q in projs:
		if q.on:
			q.copy_from(_NOTHING)
	events = []
	numbers = []
	ticks = []

static var _NOBODY := SlamPlayer.new()
static var _NOTHING := SlamProj.new()

## Where in `events` the first one is that somebody who has heard everything up to number `heard` does not know yet.
## Play `events[i]` from there on, each at step `ticks[i]`, then go on with `heard = s.last(heard)`.
func fresh(heard: int) -> int:
	var i := 0
	while i < numbers.size() and numbers[i] <= heard:
		i += 1
	return i

## The number of the last thing one has heard, with this snapshot.
func last(heard: int) -> int:
	return maxi(heard, numbers[-1]) if not numbers.is_empty() else heard

## The step in which the server makes our move `seq`, as far as this tells: there is one move for each step.
func due(seq: int) -> int:
	return tick - owed + seq - ack
