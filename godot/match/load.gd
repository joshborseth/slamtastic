class_name MatchLoad
extends RefCounted
## What somebody takes along into a match. shared/classes.ts `Load`, without kits, perks and wildcards.

## RIPSAW, HORNET or VERDICT.
var gun: int = SlamK.RIPSAW
var second: int = SlamK.SIDEKICK
var lethal: int = SlamK.FRAG
var lethals: int = 1
var tac: int = SlamK.STUN
var tacs: int = 1

## The usual things, with this gun.
static func of(first: int) -> MatchLoad:
	var l := MatchLoad.new()
	l.gun = first
	return l

func clone() -> MatchLoad:
	var l := MatchLoad.new()
	l.gun = gun
	l.second = second
	l.lethal = lethal
	l.lethals = lethals
	l.tac = tac
	l.tacs = tacs
	return l
