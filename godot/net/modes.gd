class_name NetModes
extends RefCounted
## The modes as people know them, how long each one goes, and the order of a series: shared/modes.ts.

const NAMES: Dictionary[int, String] = {
	SlamK.M_ZONE: "Hardpoint",
	SlamK.M_FUSE: "Search and Destroy",
	SlamK.M_CTRL: "Control",
	SlamK.M_TEAM: "Team Deathmatch",
}
## What a match goes to, and its minutes. 0 minutes is for a mode in rounds: each round has its own clock.
const LIMITS: Dictionary[int, int] = { SlamK.M_ZONE: 250, SlamK.M_FUSE: 6, SlamK.M_CTRL: 3, SlamK.M_TEAM: 50 }
const MINUTES: Dictionary[int, int] = { SlamK.M_ZONE: 5, SlamK.M_FUSE: 0, SlamK.M_CTRL: 0, SlamK.M_TEAM: 10 }
## The modes one can pick, in the order a menu shows them.
const PLAY: Array[int] = [SlamK.M_ZONE, SlamK.M_FUSE, SlamK.M_CTRL, SlamK.M_TEAM]
## How many games a series can be the best of, and what is played in it, one after the other.
const SERIES: Array[int] = [1, 3, 5]
const ORDER: Array[int] = [SlamK.M_ZONE, SlamK.M_FUSE, SlamK.M_CTRL]
## By the names of the command line.
const SHORT: Dictionary[String, int] = { "hp": SlamK.M_ZONE, "snd": SlamK.M_FUSE, "ctrl": SlamK.M_CTRL, "tdm": SlamK.M_TEAM }
## How good the bots are, by `skill`.
const SKILLS: PackedStringArray = ["Recruit", "Regular", "Hardened", "Veteran"]
const TEAMS: PackedStringArray = ["Vanguard", "Redline"]
## The guns one can take first.
const MAINS: Array[int] = [SlamK.RIPSAW, SlamK.HORNET, SlamK.VERDICT]

## Played in rounds in which the sides change ends.
static func in_rounds(mode: int) -> bool:
	return mode == SlamK.M_FUSE or mode == SlamK.M_CTRL

## What is played as game `i` (from 0) of a series that begins with `first`.
static func mode_at(first: int, i: int) -> int:
	return first if i == 0 else ORDER[(maxi(0, ORDER.find(first)) + i) % ORDER.size()]

## What the host sets up when nobody has changed anything.
static func usual(best: int = 5) -> Dictionary:
	return { "map": "foundry", "mode": SlamK.M_ZONE, "limit": LIMITS[SlamK.M_ZONE], "minutes": MINUTES[SlamK.M_ZONE], "ff": true, "best": best, "bots": true, "skill": 1 }

## Whatever a host asks for, as a setup that can be played. What makes no sense changes nothing, and another mode brings its usual length along.
static func tidy(now: Dictionary, asked: Dictionary) -> Dictionary:
	var s := now.duplicate()
	var mode := number(asked.get("mode"), now.mode)
	if PLAY.has(mode) and mode != now.mode:
		s.mode = mode
		s.limit = LIMITS[mode]
		s.minutes = MINUTES[mode]
	s.limit = clampi(number(asked.get("limit"), s.limit), 1, 500)
	s.minutes = 0 if in_rounds(s.mode) else clampi(number(asked.get("minutes"), s.minutes), 1, 60)
	var best := number(asked.get("best"), now.best)
	if SERIES.has(best):
		s.best = best
	s.ff = yes(asked.get("ff"), now.ff)
	s.bots = yes(asked.get("bots"), now.bots)
	s.skill = clampi(number(asked.get("skill"), now.skill), 0, SKILLS.size() - 1)
	return s

## A whole number out of something that came over the line, or `other` if it is none.
static func number(x: Variant, other: int) -> int:
	if x is int:
		return clampi(x, -0x7FFFFFFF, 0x7FFFFFFF)
	return int(x) if x is float and is_finite(x) and absf(x) < 1e9 else other

static func yes(x: Variant, other: bool) -> bool:
	return bool(x) if x is bool or x is int or x is float else other
