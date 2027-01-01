class_name ClientClock
extends RefCounted
## Which step of the match the picture shows: a blink behind the server, so there is always news to walk toward. client/match/clock.ts.

## More steps than ever are under way.
const LOOK_BACK: int = 90
const _TICK: float = SlamK.DT
## So many pieces of news back we look to see how punctual they are. One in ten may come too late for the picture, but it never waits longer than `MOST` seconds for the slow ones:
## it is better to guess for a moment (ClientWalk) than to show and hit everybody where they no longer are.
const LOOK: int = 128
const MISS: float = 0.1
const MOST: float = 0.05
## Later than this is a stall and says nothing about the next, unless so many in a row are. What comes in one lump counts as one.
const STALL: float = 0.1
const MOVED: int = 24
## The picture is never so many seconds too early by itself.
const BACK: float = 0.5

var tick: float = 0.0
## The step in which the round began, or will.
var _start: int = 0
var _last: MatchSnapshot = null
## How far the server's clock was ahead of ours as each piece came in, and where between them and ours the picture wants to be, in seconds.
var _offs: PackedFloat64Array = []
var _at: int = 0
var _best: float = 0.0
var _stalled: int = 0
var _then: float = -1.0
var _want: float = 0.0

## News came in at `now`, in seconds.
func heard(s: MatchSnapshot, now: float) -> void:
	var off := s.tick * _TICK - now
	var lump := now - _then < 0.004
	_last = s
	_then = now
	if s.m.phase == 0:
		_start = s.tick + ceili(s.m.phase_t / _TICK - 0.01)
	if not _offs.is_empty() and off < _best - STALL:
		if lump:
			return
		_stalled += 1
		if _stalled < MOVED:
			return
		_offs.clear()
		_at = 0
	_stalled = 0
	if _offs.size() < LOOK:
		_offs.append(off)
	else:
		_offs[_at] = off
		_at = (_at + 1) % LOOK
	var l := _offs.duplicate()
	l.sort()
	_best = l[-1]
	_want = maxf(l[int(l.size() * MISS)], _best - MOST) - _TICK - 0.002

## What comes of our move `seq`: everything (0), nothing (1), because it belongs to a step before the round begins or after the match is over, or between two rounds only
## what hurts nobody (2). What we do now can count already although we still hear the countdown.
func held(seq: int) -> int:
	if _last == null:
		return 0
	if _last.m.phase == 3 or _last.due(seq) <= _start:
		return 1
	return 2 if _last.m.phase == 2 else 0

## Whether the round has been on for so long, in the step `tick`, that all we still have under way belongs to it.
func runs(tick: int) -> bool:
	return tick > _start + LOOK_BACK

## Time does not run backwards for a line that wavers: it goes a little faster or slower until it is right. It leaps over what nobody wants to see any more, and back when
## the server stood still itself, as it does for a new start.
func frame(now: float, dt: float) -> void:
	var off := now + _want - tick * _TICK - dt
	if off > 0.25 or off < -BACK:
		tick += (off + dt) / _TICK
	else:
		tick += dt / _TICK * (1.0 + clampf(off * 3.0, -0.5, 0.2))
