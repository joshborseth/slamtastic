class_name BotTable
extends RefCounted
## What the bots of one match have in common: their looks at the map, and the heads of the two sides. It hangs on its MatchHost, so it is gone when the match is.

const NAME: StringName = &"bots"

var g: BotGround
var sights: BotSights
var squads: Array[BotSquad] = []
## In which step each seat was last played by a bot. People come and take one, or go.
var _last: PackedInt32Array = []
var _tick: int = -1

## The table of this match. Who comes first lays it, and how good the others on their side are is said by the first of them.
static func at(host: MatchHost, ground: BotGround, skill: float) -> BotTable:
	var t: BotTable = host.get_meta(NAME) if host.has_meta(NAME) else null
	if t == null or t.g != ground:
		t = BotTable.new()
		t.g = ground
		t.sights = BotSights.new(ground)
		t._last.resize(SlamK.SEATS)
		t._last.fill(-1000)
		for side in 2:
			t.squads.append(BotSquad.new(ground, t.sights, side, skill, host.m.seed * 2 + side))
		host.set_meta(NAME, t)
	return t

## The head of the side of `seat`, which has heard what there was in the last step.
func squad(host: MatchHost, seat: int, skill: float) -> BotSquad:
	var now := host.m.tick
	var team := host.ps[seat].team & 1
	squads[team].skill = skill
	_last[seat] = now
	if now == _tick:
		return squads[team]
	if now < _tick:
		# Another match has begun at the same table.
		sights.forget()
		_last.fill(-1000)
		_last[seat] = now
		for side in 2:
			squads[side].forget()
			squads[side].dice.seed = host.m.seed * 2 + side
	_tick = now
	sights.step(now, host.ps, host.pr)
	var bots: PackedInt32Array = []
	for i in SlamK.SEATS:
		if now - _last[i] < 3:
			bots.append(i)
	for side in 2:
		squads[side].hear(host.m, host.ps, host.pr, host.events, bots)
	return squads[team]
