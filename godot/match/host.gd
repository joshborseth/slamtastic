class_name MatchHost
extends RefCounted
## One match as the server runs it: the rules' memory, who sits where, and what each of them gets told. shared/sim.ts `Sim`, without those who watch, films,
## saving and the range.
##
## Whoever owns one calls `sit` for everybody, then `start`, and from then on sixty times a second: `input` for every seat whose moves have come in, `tick` once, and
## `news` for every seat that has somebody at the other end. What happened in the step is in `events`. Bots are seats like any other: they only never ask for `news`.

## For how many steps somebody whose moves do not come keeps going the way they went, and may make up for it afterwards: a quarter of a second, what one lost packet costs on a long line.
const LATE: int = 15
## Moves that may wait beyond that, how many times in a row somebody is out of step before we do something about it, the most steps they may take beyond one for each of ours,
## the keys one still holds down when nothing is heard, and after how many steps of that the guess is the truth.
const WAIT: int = 6
const BEATS: int = 12
const SPARE: int = 10
const GONE: int = 60
const HELD: int = SlamK.JUMP | SlamK.CROUCH | SlamK.SPRINT | SlamK.ADS | SlamK.USE
## What is left after each step of the way between where the others saw somebody and where they are, and how many metres of it nobody sees.
const EASE: float = 0.8
const SMALL: float = 0.02
## Nobody aims at a match older than their line can show: what it takes there and back, half as much again because it wavers, these steps for the picture behind it, and what the move itself came late.
const LOOSE: int = 5
## What is worth telling after this many steps or more, and how much can be kept for a seat that does not say it has heard.
const LASTS: Array[int] = [SlamK.E_KILL, SlamK.E_ZONE, SlamK.E_HOLD, SlamK.E_PLANT, SlamK.E_DEFUSE, SlamK.E_BOOM, SlamK.E_ROUND, SlamK.E_LIVE, SlamK.E_GRAB, SlamK.E_DROP, SlamK.E_SCORE, SlamK.E_OVER, SlamK.E_HOME, SlamK.E_CAP]
const STALE: int = 60
const KEPT: int = 400
## What the table at the end counts for everybody.
const COUNTS: Array[StringName] = [&"kills", &"deaths", &"assists", &"score", &"damage", &"obj_a", &"obj_b"]
## The phases of `SlamMatch.phase`: the countdown, the round, the pause after it, and the end.
const _BEFORE: int = 0
const _AFTER: int = 3

## A push, a stun or how far they are at the bomb out of a step whose moves are not all here yet: it belongs behind so many of those still to come.
class Blow:
	extends RefCounted
	var after: int
	var vx: float
	var vy: float
	var vz: float
	var stun: float
	## Below 0 when nothing has changed.
	var work: float

class Seat:
	extends RefCounted
	var cmds: Array[SlamCmd] = []
	var last: SlamCmd = SlamCmd.new()
	## The steps the others have seen without a move of ours.
	var owed: int = 0
	var least: int = 99
	var most: int = 99
	var beats: int = 0
	## The steps we may take beyond one for each step of the match.
	var spare: int = SPARE
	var quiet: int = 0
	## Whether the record among `ps` is a guess, and whether the body is still on its way to where it belongs.
	var ahead: bool = false
	var loose: bool = false
	## How many steps back they can have seen the match, as far as we know their line.
	var far: int = 99
	var stood_x: float = 0.0
	var stood_y: float = 0.0
	var stood_z: float = 0.0
	## Our record without the owed steps, as our own client knows it, and the one with them, as they left it.
	var real: SlamPlayer = SlamPlayer.new()
	var guess: SlamPlayer = SlamPlayer.new()
	var blows: Array[Blow] = []
	## What this seat has not said yet that it has heard, the oldest first, and the last number it was told.
	var pending: Array[MatchWire.Told] = []
	var told: int = 0

## Numbers events over all matches of this server, so nobody takes one of this match for one of the last.
static var _number: int = 0
## Every field of a player but those that wait for their turn in `_part`.
static var _plain: Array[StringName] = []
static var _blown: Array[StringName] = [&"vx", &"vy", &"vz", &"stun_t", &"work"]

var m: SlamMatch = SlamMatch.new()
var ps: Array[SlamPlayer] = []
var pr: Array[SlamProj] = []
var past: Array[SlamPose] = []
var map: SlamMapData
## The map's own places, but nobody comes in with their nose at a crate.
var spots: Array[SlamSpot] = []
## Everything that happened in the last step.
var events: Array[SlamEvent] = []
## Nobody and nothing moves while this is true, only the steps are counted on.
var still: bool = false
var seats: Array[Seat] = []
## The step in which the round began.
var _live: int = 0
## What was asked for by seat, until it can be handed out.
var _later: Dictionary[int, MatchLoad] = {}
var _log: SlamLog = SlamLog.new()
var _cmd: SlamCmd = SlamCmd.new()
var _keys: PackedInt32Array = []
var _scene: MatchWire.Scene = null

func _init(on: SlamMapData) -> void:
	map = on
	if _plain.is_empty():
		for f in SlamPlayer.FIELDS:
			if not _blown.has(StringName(f)):
				_plain.append(StringName(f))
	for i in SlamK.SEATS:
		ps.append(SlamPlayer.new())
		seats.append(null)
	for k in SlamK.NADES:
		pr.append(SlamProj.new())
	for k in SlamK.PAST * SlamK.SEATS:
		past.append(SlamPose.new())
	_keys.resize(SlamK.SEATS)
	if map:
		for s in map.spots:
			spots.append(s.clone())
		_face()

## Whoever would look at something near as they come in looks along the clearest way near by instead.
func _face() -> void:
	for s in spots:
		if s.kind != SlamK.S_SPAWN and s.kind != SlamK.S_ROUND_SPAWN and s.kind != SlamK.S_FORWARD_SPAWN:
			continue
		var best := _wide(s, s.yaw)
		var turn := 0.0
		if best > 4.5:
			continue
		var a := -2.4
		while a <= 2.4:
			var v := _wide(s, s.yaw + a) - absf(a) * 4.0
			if v > best + 0.5:
				best = v
				turn = a
			a += 0.15
		s.yaw += turn

## How far one sees from a place, in the direction `yaw` and a little to both sides of it.
func _wide(s: SlamSpot, yaw: float) -> float:
	var out := 25.0
	for a: float in [-0.3, -0.15, 0.0, 0.15, 0.3]:
		var hit := SlamWorld.cast(map.world, s.x, s.y + 1.62, s.z, -sin(yaw + a), 0.0, -cos(yaw + a), 25.0, SlamK.CLIP)
		if hit.hit:
			out = minf(out, hit.t)
	return out

## With `ff` bullets do not ask whose they are.
func start(mode: int, limit: int, seconds: float, seed: int, ff: bool) -> void:
	m.copy_from(SlamMatch.new())
	for q in pr:
		q.copy_from(SlamProj.new())
	for q in past:
		q.copy_from(SlamPose.new())
	m.mode = mode
	m.limit = limit
	m.clock = seconds
	m.seed = seed & 0xFFFFFFFF if seed & 0xFFFFFFFF else 1
	m.attack = seed & 1
	m.ff = 1 if ff else 0
	for i in SlamK.SEATS:
		var p := ps[i]
		var was := p.clone()
		p.copy_from(SlamPlayer.new())
		_hand(p, was)
		if _later.has(i):
			_equip(p, _later[i])
		p.team = was.team
		p.seq = was.seq
		p.active = 1 if seats[i] else 0
	for s in seats:
		if s:
			s.ahead = false
			s.owed = 0
			s.blows.clear()
	_later.clear()
	_live = 0
	_log.clear()
	Slam.start(m, ps, pr, spots, map.world, _log)
	_spread()

## What somebody took along outlasts a match.
func _hand(p: SlamPlayer, from: SlamPlayer) -> void:
	p.main = from.main
	p.second = from.second
	p.lethal = from.lethal
	p.nades_of = from.nades_of
	p.tac = from.tac
	p.tacs_of = from.tacs_of

## Writes down what somebody takes along. Whoever left their first gun at home has the second one in its place.
func _equip(p: SlamPlayer, l: MatchLoad) -> void:
	var one := l.gun == SlamK.NO_GUN
	p.main = l.second if one else l.gun
	p.second = SlamK.NO_GUN if one else l.second
	p.lethal = l.lethal
	p.nades_of = l.lethals
	p.tac = l.tac
	p.tacs_of = l.tacs

## Somebody takes a seat, `late` if the match has begun.
func sit(seat: int, team: int, load: MatchLoad, late: bool) -> void:
	seats[seat] = Seat.new()
	_later.erase(seat)
	# Help with a kill belongs to whoever sat here before, and not to whoever has come since.
	for i in SlamK.SEATS:
		ps[i].hurt_by &= ~(1 << seat)
		if seats[i]:
			seats[i].real.hurt_by &= ~(1 << seat)
			seats[i].guess.hurt_by &= ~(1 << seat)
	var p := ps[seat]
	p.copy_from(SlamPlayer.new())
	p.team = team
	_equip(p, load)
	if late and _has_it(seat, load):
		_equip(p, MatchLoad.of(SlamK.RIPSAW))
		_later[seat] = load.clone()
	p.active = 1
	if not late:
		return
	_log.clear()
	Slam.join(m, ps, spots, map.world, seat, _log)
	_spread()

## Whoever has just sat down was here before: they go on with the numbers they had, by the names of `COUNTS`. With `lives` they still have a life in the round that is on,
## and come in at their own end at once; otherwise they wait as everybody does who comes in the middle of one. It costs their side no life in Control: that one is paid for.
func resume(seat: int, counts: Dictionary, lives: bool) -> void:
	var p := ps[seat]
	for f in COUNTS:
		p.set(f, counts[f])
	if lives and not p.alive and m.phase == 1 and SlamSpawns.by_rounds(m.mode):
		# Their patience is at its end: they take the best place there is, also when an enemy sees all of them.
		p.spawn_t = -SlamSpawns.PATIENCE
		_log.clear()
		SlamSpawns.place(m, ps, spots, map.world, seat, _log)
		_spread()
	_scene = null

func stand(seat: int) -> void:
	seats[seat] = null
	_later.erase(seat)
	if m.thing == 1 and m.thing_by == seat:
		# The bomb stays where its carrier left.
		m.thing = 2
		m.thing_by = 99
		m.worker = 99
		m.thing_t = 0.0
		m.thing_vx = 0.0
		m.thing_vy = 0.0
		m.thing_vz = 0.0
	ps[seat].copy_from(SlamPlayer.new())
	_scene = null

func team(seat: int, side: int) -> void:
	ps[seat].team = side
	_scene = null

## Begins where another match broke off: at this score, and with `clock` seconds left if it is not 0.
func carry(a: int, b: int, clock: float) -> void:
	m.score_a = a
	m.score_b = b
	if m.mode == SlamK.M_FUSE or m.mode == SlamK.M_CTRL:
		m.round = a + b
	if clock:
		m.clock = clock
	_scene = null

## Keeps the first countdown at its beginning.
func hold() -> void:
	if m.phase == _BEFORE and not _live:
		m.phase_t = 6.0

## Another class: at once if nothing has started, otherwise the next time they come back or a round begins.
func arm(seat: int, load: MatchLoad) -> void:
	if not seats[seat]:
		return
	_later[seat] = load.clone()
	_rearm()

## Whether another one of their side carries the Verdict that `load` has. There is one for each side, and whoever lays it down for another gun has it until they fall:
## who gets it next waits for that. (Ours: the original has no such rule.)
func _has_it(seat: int, load: MatchLoad) -> bool:
	if load.gun != SlamK.VERDICT:
		return false
	for i in SlamK.SEATS:
		if i != seat and seats[i] and ps[i].team == ps[seat].team and ps[i].main == SlamK.VERDICT:
			return true
	return false

## Hands out what was asked for to everybody who may have theirs now. First to those who take no Verdict: one of them may lay it down.
func _rearm() -> void:
	var asked: Array[int] = _later.keys()
	asked.sort_custom(func(a: int, b: int) -> bool: return _later[a].gun != SlamK.VERDICT and _later[b].gun == SlamK.VERDICT)
	for seat in asked:
		var p := ps[seat]
		if p.alive and m.phase != _BEFORE or _has_it(seat, _later[seat]):
			continue
		var was := p.clone()
		_equip(p, _later[seat])
		_later.erase(seat)
		if p.main == was.main and p.second == was.second and p.lethal == was.lethal and p.nades_of == was.nades_of and p.tac == was.tac and p.tacs_of == was.tacs_of:
			continue
		p.slot = 0
		p.ammo_a = 0 if p.main == SlamK.NO_GUN else SlamGuns.gun(p.main).mag
		p.ammo_b = 0 if p.second == SlamK.NO_GUN else SlamGuns.gun(p.second).mag
		p.nades = p.nades_of
		p.tacs = p.tacs_of
		p.fire_cd = 0.0
		p.bolt_t = 0.0
		p.reload_t = 0.0
		p.cook = 0.0
		p.nade_t = 0.0
		p.tac_t = 0.0
		p.swap_t = 0.3

## How long the line of a player takes there and back, in ms.
func line(seat: int, ms: int) -> void:
	if seats[seat]:
		seats[seat].far = ceili(ms / 1000.0 / SlamK.DT * 1.5) + LOOSE

## The moves that have come in for a seat, the oldest first. Those that came before are left out, so each may be sent several times.
## `late` of a move says what its client has heard by then: see wire.gd.
func input(seat: int, cmds: Array[SlamCmd]) -> void:
	var s := seats[seat]
	if not s:
		return
	var heard := 0
	for c in cmds:
		heard = maxi(heard, c.late)
		var before := s.cmds[-1] if not s.cmds.is_empty() else s.last
		if c.seq > before.seq and s.cmds.size() < 120:
			s.cmds.append(c.clone())
	# Nobody has heard what they were never told.
	if heard > s.told:
		return
	var n := 0
	while n < s.pending.size() and s.pending[n].number <= heard:
		n += 1
	if n:
		s.pending = s.pending.slice(n)

## Gives one move to the rules. A guess moves only this body. What it would do to others waits for the real move.
func _drive(seat: int, c: SlamCmd, guess: bool = false) -> void:
	var s := seats[seat]
	var p := ps[seat]
	var idle := c.keys & SlamK.IDLE
	_cmd.seq = c.seq
	_cmd.keys = 0 if idle else c.keys
	_cmd.mx = 0.0 if idle else c.mx
	_cmd.my = 0.0 if idle else c.my
	_cmd.yaw = p.yaw if idle else c.yaw
	_cmd.pitch = p.pitch if idle else c.pitch
	_cmd.guess = 1 if guess else 0
	_cmd.late = 0 if guess else s.owed
	_cmd.view = maxf(c.view, m.tick - s.far - s.owed)
	Slam.drive(m, ps, past, pr, map.world, _cmd, seat, _log)

## The same move with other keys, and nobody going anywhere.
func _stands(c: SlamCmd, keys: int) -> SlamCmd:
	var o := c.clone()
	o.keys = keys
	o.mx = 0.0
	o.my = 0.0
	return o

## Gives up the guess for what is known, with all that has been done to them meanwhile.
func _truth(i: int, s: Seat) -> void:
	if s.ahead:
		ps[i].copy_from(s.real)
		s.ahead = false
	_blow(ps[i], s.blows)
	s.blows = []

## Somebody feels these now.
func _blow(p: SlamPlayer, l: Array[Blow]) -> void:
	for b in l:
		p.vx += b.vx
		p.vy += b.vy
		p.vz += b.vz
		p.stun_t = maxf(p.stun_t, b.stun)
		if b.work >= 0.0:
			p.work = b.work

## One of the missing moves has been made, or is let go: what came next to it is felt by the true body.
func _near(i: int, s: Seat, gone: int = 1) -> void:
	if s.blows.is_empty():
		return
	var now: Array[Blow] = []
	var rest: Array[Blow] = []
	for b in s.blows:
		b.after -= gone
		if b.after <= 0:
			now.append(b)
		else:
			rest.append(b)
	_blow(ps[i], now)
	s.blows = rest

## Takes the steps that have become due for one player. Moves come in lumps, or late: the body goes on as it went until they are here, so nobody sees it stop and leap,
## and then they take the place of what was guessed. So their own client is right about where they are, however bad the line is.
func _move(i: int, s: Seat) -> void:
	var p := ps[i]
	var anew := not s.cmds.is_empty()
	var steps := 1
	s.owed = mini(s.owed + 1, LATE)
	s.quiet += 1
	if s.ahead:
		_part(i, s)
	if anew:
		if s.ahead:
			p.copy_from(s.real)
			s.ahead = false
		# More than can be made up for: some moves are let go, or this player would play on behind everybody else for good. They are the last ones: the first ones go on from where the line broke,
		# and their client stood still soon after. Whoever was given up on begins anew with the last ones. A shot this old is for nobody.
		var all := s.cmds.size()
		var over := all - s.owed - WAIT
		if over > 0 and s.quiet > GONE:
			s.last = s.cmds[over - 1]
			s.cmds = s.cmds.slice(over)
		elif over > 0:
			var seq := s.cmds[-1].seq
			s.cmds.resize(all - over)
			for n in s.cmds.size():
				if all - n > LATE + WAIT:
					s.cmds[n].keys &= ~(SlamK.FIRE | SlamK.MELEE)
			s.cmds[-1].seq = seq
		s.quiet = 0
		while s.owed and not s.cmds.is_empty():
			var c: SlamCmd = s.cmds.pop_front()
			s.last = c
			var early := m.tick + 2 - s.owed <= _live and not c.keys & SlamK.IDLE
			s.owed -= 1
			# A late move belongs to the step it was made for. If the round had not begun by then, it cannot give anybody a head start, and their client knows that.
			if early:
				_drive(i, _stands(c, c.keys & (SlamK.CROUCH | SlamK.ADS | SlamK.SWAP)))
				p.held = c.keys
			else:
				_drive(i, c)
			_near(i, s)
		# Whoever always has some left over, or always some too few, is out of step with us, and falls in again bit by bit.
		s.least = mini(s.least, s.owed)
		s.most = mini(s.most, s.cmds.size())
		s.beats += 1
		if s.beats == BEATS:
			if s.least:
				var n := ceili(s.least / 3.0)
				s.owed -= n
				_near(i, s, n)
				s.spare = mini(s.spare + 1, SPARE)
			elif s.most and s.spare:
				s.last = s.cmds.pop_front()
				_drive(i, s.last)
				s.spare -= 1
				s.loose = true
			s.least = 99
			s.most = 99
			s.beats = 0
		steps = s.owed
	if not p.alive:
		s.loose = false
		s.blows = []
		return
	if s.owed or s.loose:
		if not s.ahead:
			s.real.copy_from(p)
		# Nobody there any more: the body stays under the same laws, only nobody steers it. After a second that is the truth for their own client as well.
		var said := _log.n()
		var guess := s.quiet < GONE
		var on: SlamCmd
		if s.quiet > LATE:
			on = _stands(s.last, 0)
		else:
			on = s.last.clone()
			on.keys &= HELD
		for k in range(1, steps + 1):
			_drive(i, on, guess)
			if anew and not s.blows.is_empty():
				_blow(p, s.blows.filter(func(b: Blow) -> bool: return b.after == k))
		if guess:
			_log.cut(said)
		# Where the guess was wrong the body does not leap to the right place, it goes there while it goes on.
		if s.loose:
			var x := (s.stood_x + p.vx / 60.0 - p.x) * EASE
			var y := (s.stood_y + p.vy / 60.0 - p.y) * EASE
			var z := (s.stood_z + p.vz / 60.0 - p.z) * EASE
			var far := sqrt(x * x + y * y + z * z)
			s.loose = far > SMALL and far < 2.0
			if s.loose:
				p.x += x
				p.y += y
				p.z += z
		s.guess.copy_from(p)
		s.ahead = guess
		if not s.ahead:
			s.owed = 0
			s.blows = []
		if s.owed:
			s.loose = true
	s.stood_x = p.x
	s.stood_y = p.y
	s.stood_z = p.z

## What the others and the match have done to somebody who is ahead of their own moves is as true for the real one: at once, but for what moves their feet. That comes after the moves
## it came after for them, so their own client, which has made those, can know what a blast of theirs does to them, and nobody is thrown farther for a bad line.
func _part(i: int, s: Seat) -> void:
	var p := ps[i]
	var real := s.real
	var guess := s.guess
	if p.alive != guess.alive:
		s.ahead = false
		s.blows = []
		return
	# Only a new round puts somebody somewhere else. That is all they are then.
	var put := p.x != guess.x or p.y != guess.y or p.z != guess.z
	var b := Blow.new()
	b.after = s.owed
	b.vx = p.vx - guess.vx
	b.vy = p.vy - guess.vy
	b.vz = p.vz - guess.vz
	b.stun = p.stun_t if p.stun_t != guess.stun_t else 0.0
	b.work = p.work if p.work != guess.work else -1.0
	if put:
		s.blows = []
		for f in _blown:
			if p.get(f) != guess.get(f):
				real.set(f, p.get(f))
	elif b.stun or b.work >= 0.0 or b.vx or b.vy or b.vz:
		if s.owed:
			s.blows.append(b)
		else:
			_blow(real, [b] as Array[Blow])
	for f in _plain:
		var v: Variant = p.get(f)
		if v != guess.get(f):
			real.set(f, v)
	guess.copy_from(p)

func _rest() -> void:
	m.tick += 1
	_log.clear()
	for i in SlamK.SEATS:
		var s := seats[i]
		if not s:
			continue
		# Whoever ran stands, or everybody would see them run on the spot. What was asked for meanwhile is not made up for.
		_truth(i, s)
		var p := ps[i]
		s.last = _stands(s.cmds[-1] if not s.cmds.is_empty() else s.last, 0)
		s.cmds.clear()
		s.owed = 0
		s.loose = false
		p.vx = 0.0
		p.vz = 0.0
		p.seq = s.last.seq
		p.held = 0
		var q := past[m.tick % SlamK.PAST * SlamK.SEATS + i]
		q.x = p.x
		q.y = p.y
		q.z = p.z
		q.h = p.height
	_spread()

## One step of the match.
func tick() -> void:
	if still:
		_rest()
		return
	_log.clear()
	if m.tick % 1200 == 0:
		for s in seats:
			if s:
				s.spare = mini(s.spare + 1, SPARE)
	# Whoever goes first in a step has a tiny edge, so everyone takes turns at it, once forward and once back, so that it is even between any two.
	var turn := m.tick
	for k in SlamK.SEATS:
		var i := (turn + (8 - k if turn & 8 else k)) % 8
		var s := seats[i]
		if not s:
			continue
		_move(i, s)
		# A plant or a defusal goes on over a gap in the line. Whoever is at it stands still anyway, so nobody gains by it.
		_keys[i] = 0 if s.quiet > GONE else s.last.keys & SlamK.USE if s.quiet > LATE else s.last.keys
	Slam.tick(m, ps, past, pr, _keys, spots, map.world, _log)
	if not _later.is_empty():
		_rearm()
	for i in SlamK.SEATS:
		if seats[i] and seats[i].ahead:
			_part(i, seats[i])
	_spread()

## Takes what the rules have said to everybody's pile.
func _spread() -> void:
	_scene = null
	events = _log.list.duplicate()
	if events.is_empty():
		return
	var all: Array[MatchWire.Told] = []
	for e in events:
		if e.kind == SlamK.E_LIVE:
			_live = m.tick
		_number += 1
		all.append(MatchWire.pack_event(e, _number, m.tick, LASTS.has(e.kind)))
	for s in seats:
		if not s:
			continue
		s.pending.append_array(all)
		# Nobody listens there, or not for a long time: they will not need the oldest of it.
		if s.pending.size() > KEPT + SlamK.EVENTS:
			s.pending = s.pending.slice(-KEPT)

## What this seat hears after the step just made: `MatchWire.read_snapshot` reads it. Empty for an empty seat.
func news(seat: int) -> PackedByteArray:
	var s := seats[seat]
	if not s:
		return PackedByteArray()
	if not _scene:
		_scene = MatchWire.pack_scene(m, ps, pr)
	if not s.pending.is_empty():
		if m.tick - s.pending[0].tick >= STALE:
			s.pending = s.pending.filter(func(t: MatchWire.Told) -> bool: return t.lasts or m.tick - t.tick < STALE)
		if not s.pending.is_empty():
			s.told = s.pending[-1].number
	return MatchWire.pack_snapshot(seat, s.last.seq, s.cmds.size(), s.owed, s.real if s.ahead else ps[seat], _scene, s.pending)

# ---- For whoever wants to know what a seat can see ----

## Casts a ray from the live eyes of a seat to mark a surface or a visible enemy: { at: Vector3, danger: bool }, and `danger` is always true for an enemy.
## Empty when they are dead, when the match is over, or when they look into the open sky.
func cast_mark(seat: int, yaw: float, pitch: float, danger: bool) -> Dictionary:
	if seat < 0 or seat >= SlamK.SEATS or not seats[seat]:
		return {}
	var p := ps[seat]
	if not p.active or not p.alive or m.phase == _AFTER:
		return {}
	var y0 := yaw if is_finite(yaw) and absf(yaw) < 1e5 else p.yaw
	var p0 := clampf(pitch, -1.55, 1.55) if is_finite(pitch) else p.pitch
	var ox := p.x
	var oy := p.y + p.height - SlamK.EYE
	var oz := p.z
	var cp := cos(p0)
	var dx := -sin(y0) * cp
	var dy := sin(p0)
	var dz := -cos(y0) * cp
	var hit := SlamWorld.cast(map.world, ox, oy, oz, dx, dy, dz, 140.0, SlamK.THIN | SlamK.CLIP)
	var wall := hit.t if hit.hit else 140.0
	var foe := Vector3.ZERO
	var nearest := INF
	for o in ps:
		if o == p or not o.active or not o.alive or o.team == p.team:
			continue
		var along := (o.x - ox) * dx + (o.y + o.height * 0.58 - oy) * dy + (o.z - oz) * dz
		if along < 0.2 or along > 100.0 or along >= wall or along >= nearest:
			continue
		var py := oy + dy * along
		if SlamK.len2(ox + dx * along - o.x, oz + dz * along - o.z) > minf(1.15, 0.45 + along * 0.022) or py < o.y - 0.25 or py > o.y + o.height + 0.35:
			continue
		var pose := SlamPose.new()
		pose.x = o.x
		pose.y = o.y
		pose.z = o.z
		pose.h = o.height
		if not SlamFight.shows(map.world, ox, oy, oz, pose) or veiled(Vector3(ox, oy, oz), Vector3(o.x, o.y + o.height * 0.7, o.z)):
			continue
		nearest = along
		foe = Vector3(o.x, o.y + o.height * 0.85, o.z)
	if nearest < INF:
		return { at = foe, danger = true }
	if not hit.hit:
		return {}
	return { at = Vector3(ox + dx * wall, oy + dy * wall, oz + dz * wall) + Vector3(hit.nx, hit.ny, hit.nz) * (0.35 if hit.ny > 0.7 else 0.14), danger = danger }

## Whether standing smoke lies between two places. It is as good as a ball around its middle, and does not count behind a wall that it cannot go around either.
func veiled(a: Vector3, b: Vector3) -> bool:
	var d := b - a
	var long := d.length_squared()
	for q in pr:
		if not q.on or q.kind != SlamK.T_CLOUD or q.t > SlamK.SMOKE_TIME - 0.5 or q.t < 1.0:
			continue
		var mid := Vector3(q.x, q.y + 1.2, q.z)
		var way := a + d * clampf(d.dot(mid - a) / (long if long else 1.0), 0.0, 1.0) - mid
		var far := way.length()
		if far > SlamK.SMOKE_WIDE * 0.85:
			continue
		if far < 0.05 or not SlamWorld.cast(map.world, mid.x, mid.y, mid.z, way.x / far, way.y / far, way.z / far, far, SlamK.THIN | SlamK.CLIP).hit:
			return true
	return false
