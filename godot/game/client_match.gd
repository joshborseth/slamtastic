class_name ClientMatch
extends RefCounted
## One match as the player at this computer lives it: plays their own moves ahead and sets them right when the server says otherwise, shows everybody else a blink in the past
## and smooth, and tells everything that happens exactly once, at the moment it should be seen and heard. client/match/self.ts, people.ts and the middle of client/game.ts.
##
## Whoever owns one:
##   var c := ClientMatch.new(view, map, seat, hands, func(bytes): Net.send_commands(bytes))
##   c.hear(bytes, now)        for every `Net.snapshot`, `now` in seconds of any clock that only goes forward
##   c.frame(now, dt)          before every drawn frame: takes the steps that have come due, sends them, and fills the view
##
## `hands` is a `Pilot`, or anything else with `sample(view) -> SlamCmd`. What it may have besides is used if it is there: `yaw` and `pitch` (where the hand looks right now),
## `urgent` (take the next step now and not when it is due), `settle(c, kick_before, after) -> Vector2` and `face(yaw, pitch)`, as input/pilot.gd explains them,
## and `body`, which is set to my player as the last step left it.
##
## The steps are counted here and not by Godot's `_physics_process`, as the original does it: a press of the trigger does not wait for the next step, that one is taken at once
## and the one after it so much later. Over a second there are sixty of them all the same.
##
## What is told, and when:
##   - my own shots, jumps, slides, landings, cancels, reloads, throws: in the step in which I make them. What the server says of them later is dropped.
##   - whom I hit (E_HIT with `ny` 0): with the shot. The server's word for the same hit is dropped, unless it killed: then it comes as an E_HIT with `ny` 1, followed by the E_KILL.
##   - what is done to me, what blows up, and what the match says of itself (rounds, hills, the bomb): as soon as the server says it.
##   - everything else: when the picture gets to the step in which it happened.
## My own grenades lie in the last places of `view.projs`, and my own E_THROW and E_BOUNCE name them by those.

## So many of our moves without an answer, beyond the usual, and we stand still: the server lets nobody go on longer than a quarter of a second without hearing from them,
## and would only put us back. A line that often wavers as much as that gets a little more, up to a limit. And after so many the server has given up on what it did not hear in time.
const SILENT: int = 20
const WAVERS: int = 30
const LOST: int = 21
## After so many seconds without a word nothing gets through: neither do we hear what happens, nor does anybody hear of us.
const STUCK: float = 1.0
## So many pieces of news are kept.
const KEPT: int = 50
## Steps after which what happened is too old to be shown. What the HUD counts on is told however old it is.
const OLD: float = 60.0
## The server put us right by more than this many metres: worth counting.
const WORTH: float = 0.01
## Two records that are no further apart than this, in any number, are the same: the line has 32 bits for what we have 64 for.
const SAME: float = 0.00002
## For so many of our last moves we remember where we believed to be after them.
const BELIEVED: int = 64

const _MINE: Array[int] = [SlamK.E_SHOT, SlamK.E_PELLET, SlamK.E_JUMP, SlamK.E_LAND, SlamK.E_SLIDE, SlamK.E_CANCEL, SlamK.E_RELOAD, SlamK.E_SWAP, SlamK.E_MELEE, SlamK.E_DRY]
const _AT_ONCE: Array[int] = [SlamK.E_ZONE, SlamK.E_HOLD, SlamK.E_PLANT, SlamK.E_DEFUSE, SlamK.E_BOOM, SlamK.E_ROUND, SlamK.E_LIVE, SlamK.E_GRAB, SlamK.E_DROP, SlamK.E_SCORE, SlamK.E_OVER, SlamK.E_HOME, SlamK.E_CAP, SlamK.E_BLAST]
var view: MatchView
var world: SlamWorld
var me: int
var clock := ClientClock.new()
## My own player as the last step left it. Always the same object.
var own := SlamPlayer.new()
## The last news, and the last `KEPT` of them, the oldest first.
var last: MatchSnapshot = null
var snaps: Array[MatchSnapshot] = []
## The news that was the oldest and is not needed any more: the next is written into it.
var _spare: MatchSnapshot = null
var hits: ClientHits
var throws: ClientThrows
## Number of the last event we have heard. Every match begins at 0: its first news has only what happened in it.
var heard: int = 0

## What the server moved us by, shown a little later than it happened.
var soft := Vector3.ZERO
## How often it did, the distances in metres, the last and the longest, and how often that was more than `far_limit`.
var fixes: int = 0
var fix_last: float = 0.0
var fix_most: float = 0.0
var far_fixes: int = 0
## The phase of the match in the last news.
var _phase: int = -1
## How many pieces of news needed none of our moves made again.
var agreed: int = 0
## Writes every one of them down, for whoever looks for the reason.
var say_far: bool = false
var far_limit: float = 0.25
## Steps taken, steps in which we stood still because nothing got through, and news that came late or twice.
var steps: int = 0
var deaf_steps: int = 0
var stale: int = 0
## Called after each of our steps with its number: for tests, who want to know where we believed to be.
var on_step: Callable

var _hands: Object
var _send: Callable
var _sites: Array[SlamSpot] = []
var _pending: Array[SlamCmd] = []
var _sent: Array[SlamCmd] = []
var _new: int = 0
var _seq: int = 0
## Time that has gone by since the last step. Below 0 when that one was taken early.
var _acc: float = 0.0
## My player one step before now, and the one before that, for the moments in which the last one was taken early.
var _before := SlamPlayer.new()
var _older := SlamPlayer.new()
## How many moves are on their way as a rule, how many more that sometimes is, the last one the server has made, and how far its steps are ahead of our moves.
var _usual: float = 0.0
var _wide: float = 0.0
var _ack: int = 0
var _lead: int = 0
var _now: float = 0.0
var _heard_at: float = 0.0
## What was planted or defused with which of our moves, whatever the news still says of it.
var _done_thing: int = -1
var _done_seq: int = 0
## When we last shot at somebody who could not be hurt yet.
var _vain: float = -9.0
## What waits for the picture: [step, event].
var _late: Array[Array] = []
## By seat: how they walk, and the step in which they fell for us when that was shown ahead of the picture, or -1.
var _walks: Array[ClientWalk] = []
var _fell: PackedInt64Array = []
## Our own record after each of our last moves, by its number. Most news only says that it was so, and then nothing has to be done again.
var _believed: Array[SlamPlayer] = []
var _cmd := SlamCmd.new()
var _log := SlamLog.new()
var _nobody: Array[SlamPose] = []

func _init(to: MatchView, map: SlamMapData, seat: int, hands: Object, send: Callable) -> void:
	view = to
	world = map.world
	me = seat
	_send = send
	hits = ClientHits.new(self)
	throws = ClientThrows.new(self)
	for s in map.spots:
		if s.kind == SlamK.S_SITE and _sites.size() < 2:
			_sites.append(s)
	for i in SlamK.SEATS:
		_walks.append(ClientWalk.new())
		_fell.append(-1)
	for i in BELIEVED:
		_believed.append(null)
	hold(hands)

## Somebody else takes the keys.
func hold(hands: Object) -> void:
	_hands = hands
	if "body" in hands:
		hands.set("body", own)

## The match is over for us. Without this it would never be let go: it and its parts hold each other.
func close() -> void:
	hits = null
	throws = null
	last = null
	snaps.clear()
	on_step = Callable()
	_send = Callable()
	if "body" in _hands:
		_hands.set("body", null)
	_hands = null

func stuck() -> bool:
	return _now - _heard_at > STUCK

# ---- What the server says ----

func hear(bytes: PackedByteArray, now: float) -> void:
	var s := MatchWire.read_snapshot(bytes, _spare)
	_spare = null
	if s == null or s.seat != me:
		return
	_now = maxf(_now, now)
	_heard_at = _now
	if last != null and s.tick <= last.tick:
		stale += 1
		return
	var first := last == null
	var anew := not first and s.m.round != last.m.round
	clock.heard(s, now)
	if anew:
		# A new round puts everybody somewhere else at once. The picture does not walk there out of the last one, in which some of them still lie.
		snaps.clear()
		for l in _late:
			if MatchHost.LASTS.has(l[1].kind):
				_tell(l[1])
		_late.clear()
		for i in SlamK.SEATS:
			_walks[i].still()
			_fell[i] = -1
	last = s
	snaps.append(s)
	if snaps.size() > KEPT:
		_spare = snaps.pop_front()
	var back := _take(s, first, anew)
	view.m.copy_from(s.m)
	if first:
		clock.tick = s.tick - 2.0
		_fill(0.0)
	elif back:
		view.seats[me].copy_from(own)
	if back:
		_face()
	var from := s.fresh(heard)
	heard = s.last(heard)
	var blast := false
	for i in range(from, s.events.size()):
		var e := s.events[i]
		if _known(e, s):
			continue
		blast = e.kind == SlamK.E_BLAST or e.kind == SlamK.E_BOOM or (blast and (e.kind == SlamK.E_HIT or e.kind == SlamK.E_KILL))
		if blast or _near(e):
			_tell(e)
		else:
			_late.append([s.ticks[i], e])
	hits.settle(s.ack)
	throws.settle(s)

func _face() -> void:
	if _hands.has_method("face"):
		_hands.call("face", own.yaw, 0.0)

## Whether this has been shown already, when we did it.
func _known(e: SlamEvent, s: MatchSnapshot) -> bool:
	if throws.told(e, s):
		return true
	if e.a != me:
		return false
	if e.kind == SlamK.E_HIT and e.b != me:
		return hits.told(e, s.ack) and e.ny != 1.0
	if e.kind == SlamK.E_SAFE:
		return _now - _vain < 0.5
	return _MINE.has(e.kind)

## What we do to somebody or they do to us is not held back until the picture gets there: marker, sound and body belong in one frame. Nor is what the match says of itself.
func _near(e: SlamEvent) -> bool:
	match e.kind:
		SlamK.E_SHOT, SlamK.E_PELLET:
			return e.v == SlamK.ON_BODY + me
		SlamK.E_HIT, SlamK.E_KILL:
			return e.a == me or e.b == me
		SlamK.E_SPAWN, SlamK.E_SAFE:
			return e.a == me
	return _AT_ONCE.has(e.kind)

func _tell(e: SlamEvent) -> void:
	if e.kind == SlamK.E_KILL and e.b < SlamK.SEATS:
		_fell[e.b] = last.tick
	view.tell(e)

## Takes the server's word for where we are, then walks the steps again that it has not seen. True when we are back in play, as everybody is in a round that begins `anew`,
## whether they fell in the last one or not.
func _take(s: MatchSnapshot, first: bool, anew: bool) -> bool:
	var o := own
	var stood := Vector3(o.x, o.y, o.z)
	var was_speed := Vector3(o.vx, o.vy, o.vz)
	var was := o.alive
	var right := not first and not anew and was == 1 and _right(s)
	if not right:
		o.copy_from(s.own)
	var late := _pending.size() - _usual
	var gone := 0
	while gone < _pending.size() and _pending[gone].seq <= s.ack:
		gone += 1
	if gone:
		_pending = _pending.slice(gone)
	var lead := s.tick - s.ack
	if first:
		_seq = maxi(_seq, s.ack)
		_usual = _pending.size()
	# Nobody waits for the moves that broke off with the line any more.
	elif s.owed == 0 and s.ack == _ack and lead > _lead + LOST:
		_pending.clear()
		_lead = lead
	if s.ack != _ack:
		var n := _pending.size()
		_usual += (n - _usual) * (1.0 if n < _usual else 0.02)
		_ack = s.ack
		_lead = lead
		_wide = maxf(_wide * 0.998, late + 3.0 if late < WAVERS else 0.0)
	# What we did before we knew of the new round does not turn us away from where it has us look.
	if anew:
		for c in _pending:
			c.yaw = o.yaw
			c.pitch = o.pitch
	if not first:
		throws.before(s)
	if s.ack >= _done_seq:
		_done_thing = -1
		_done_seq = 0
	# As a rule the server says what we knew. Then we stand where our last move has put us already.
	if right:
		agreed += 1
		o.hp = s.own.hp
		o.regen_t = s.own.regen_t
		o.hurt_by = s.own.hurt_by
		o.kills = s.own.kills
		o.deaths = s.own.deaths
		o.assists = s.own.assists
		o.score = s.own.score
		o.damage = s.own.damage
		o.obj_a = s.own.obj_a
		o.obj_b = s.own.obj_b
		return false
	for c in _pending:
		_step(c, clock.held(c.seq), _nobody)
		_toil(c, s.m)
		throws.again(c.seq)
		_believe()
	if o.alive and was and not first and not anew:
		var by := stood - Vector3(o.x, o.y, o.z)
		var far := by.length()
		# When a round or the match ends the server stops everybody, and we were a few steps ahead: that is no wrong guess of ours.
		if far > WORTH and s.m.phase == _phase:
			fixes += 1
			fix_last = far
			fix_most = maxf(fix_most, far)
			if far > far_limit:
				far_fixes += 1
				if say_far:
					print("put right at tick %d, move %d of %d, by %s, now %s, speed %s, was %s, slide %.2f mantle %.2f stun %.2f" % [s.tick, s.ack, _seq, -by, Vector3(o.x, o.y, o.z), Vector3(o.vx, o.vy, o.vz), was_speed, o.slide_t, o.mantle_t, o.stun_t])
		soft += by
		if soft.length() > 2.0:
			soft = Vector3.ZERO
		for p: SlamPlayer in [_before, _older]:
			p.x -= by.x
			p.y -= by.y
			p.z -= by.z
	else:
		_before.copy_from(o)
		_older.copy_from(o)
		soft = Vector3.ZERO
	_phase = s.m.phase
	return o.alive == 1 and (was == 0 or first or anew)

## What only the server works out and none of our moves depends on. It is taken over as it comes.
const TOLD: Array[StringName] = [&"hp", &"regen_t", &"hurt_by", &"kills", &"deaths", &"assists", &"score", &"damage", &"obj_a", &"obj_b"]

## Whether two records of a player say the same, but for what the line rounds off and for `TOLD`. All the other `SlamPlayer.FIELDS`: a test counts them.
static func same(a: SlamPlayer, b: SlamPlayer) -> bool:
	if a.ground != b.ground or a.slid != b.slid or a.held != b.held or a.slot != b.slot or a.main != b.main or a.second != b.second or a.ammo_a != b.ammo_a:
		return false
	if a.ammo_b != b.ammo_b or a.streak != b.streak or a.lethal != b.lethal or a.nades_of != b.nades_of or a.nades != b.nades or a.tac != b.tac or a.tacs_of != b.tacs_of:
		return false
	if a.tacs != b.tacs or a.alive != b.alive or a.team != b.team or a.active != b.active or a.seq != b.seq or a.run != b.run or a.want != b.want or a.fell != b.fell:
		return false
	if a.cut != b.cut:
		return false
	if absf(a.x - b.x) > SAME or absf(a.y - b.y) > SAME or absf(a.z - b.z) > SAME or absf(a.vx - b.vx) > SAME or absf(a.vy - b.vy) > SAME or absf(a.vz - b.vz) > SAME:
		return false
	if absf(a.yaw - b.yaw) > SAME or absf(a.pitch - b.pitch) > SAME or absf(a.height - b.height) > SAME or absf(a.slide_t - b.slide_t) > SAME:
		return false
	if absf(a.slide_cd - b.slide_cd) > SAME or absf(a.snap_t - b.snap_t) > SAME or absf(a.tired - b.tired) > SAME or absf(a.knees - b.knees) > SAME:
		return false
	if absf(a.coyote - b.coyote) > SAME or absf(a.kick_p - b.kick_p) > SAME or absf(a.kick_y - b.kick_y) > SAME or absf(a.loose - b.loose) > SAME or absf(a.ads - b.ads) > SAME:
		return false
	if absf(a.sprint - b.sprint) > SAME or absf(a.fire_cd - b.fire_cd) > SAME or absf(a.bolt_t - b.bolt_t) > SAME or absf(a.reload_t - b.reload_t) > SAME:
		return false
	if absf(a.swap_t - b.swap_t) > SAME or absf(a.melee_t - b.melee_t) > SAME or absf(a.nade_t - b.nade_t) > SAME or absf(a.cook - b.cook) > SAME:
		return false
	if absf(a.tac_t - b.tac_t) > SAME or absf(a.stun_t - b.stun_t) > SAME or absf(a.spawn_t - b.spawn_t) > SAME or absf(a.safe_t - b.safe_t) > SAME:
		return false
	if absf(a.work - b.work) > SAME or absf(a.mantle_t - b.mantle_t) > SAME or absf(a.want_t - b.want_t) > SAME or absf(a.wet - b.wet) > SAME or absf(a.deep_t - b.deep_t) > SAME:
		return false
	if absf(a.hop_t - b.hop_t) > SAME or absf(a.jam_t - b.jam_t) > SAME or absf(a.jolt_p - b.jolt_p) > SAME or absf(a.jolt_y - b.jolt_y) > SAME:
		return false
	if absf(a.sore_p - b.sore_p) > SAME or absf(a.sore_y - b.sore_y) > SAME or absf(a.rest_t - b.rest_t) > SAME or absf(a.jump_t - b.jump_t) > SAME:
		return false
	return true

## Whether the server has come to where we believed to be after our move `s.ack`, and nothing else is new that our later moves would have to be made again for.
func _right(s: MatchSnapshot) -> bool:
	if s.m.mode == SlamK.M_FUSE or s.m.phase != _phase or s.m.phase != 1 or not clock.runs(s.tick) or not throws.quiet():
		return false
	var was := _believed[s.ack % BELIEVED]
	return was != null and was.seq == s.ack and same(was, s.own)

## Remembers our record as it is after the move we have just made.
func _believe() -> void:
	var i := own.seq % BELIEVED
	if _believed[i] == null:
		_believed[i] = SlamPlayer.new()
	_believed[i].copy_from(own)

# ---- Our own steps ----

## Plays one move ahead. What happens in it is then in `_log`.
func _step(c: SlamCmd, held: int, them: Array[SlamPose]) -> void:
	var idle := c.keys & SlamK.IDLE != 0
	_cmd.seq = c.seq
	_cmd.keys = 0 if idle else c.keys
	_cmd.mx = 0.0 if idle else c.mx
	_cmd.my = 0.0 if idle else c.my
	_cmd.yaw = own.yaw if idle else c.yaw
	_cmd.pitch = own.pitch if idle else c.pitch
	_cmd.view = c.view
	_log.clear()
	Slam.predict(own, world, _cmd, me, held, them, _log)

## The bomb after such a move of ours, as `fuse_rules` in sim/modes.gd has it: whoever plants or defuses stands still from the next move on, and not only once word of it comes back.
## `m` is the match by the last news.
func _toil(c: SlamCmd, m: SlamMatch) -> void:
	if m.mode != SlamK.M_FUSE or m.phase != 1:
		return
	var p := own
	var on := c.keys & SlamK.USE != 0 and p.alive == 1 and not (m.thing == _done_thing and c.seq > _done_seq)
	var long := SlamK.PLANT
	if m.thing == 1:
		on = on and m.thing_by == me and p.ground == 1 and _sites.any(func(s: SlamSpot) -> bool: return SlamModes.within(p, s))
	else:
		long = SlamK.DEFUSE
		on = on and m.thing == 3 and p.team != m.attack and SlamK.len2(p.x - m.thing_x, p.z - m.thing_z) < 1.6 and absf(p.y - m.thing_y) < 1.2
	p.work = p.work + SlamK.DT / long if on else 0.0
	if p.work >= 1.0:
		p.work = 0.0
		_done_thing = m.thing
		_done_seq = c.seq

## One step: what the hands ask for now, played ahead, shown, and put with what is to be sent.
func _act() -> void:
	_older.copy_from(_before)
	_before.copy_from(own)
	# Whoever plays on while nothing gets through would only be put back to where the line broke.
	var deaf := stuck() or _pending.size() > _usual + maxf(SILENT, _wide)
	var c: SlamCmd = (_hands.call("sample", view) as SlamCmd).clone()
	_seq += 1
	steps += 1
	c.seq = _seq
	c.view = maxf(0.0, clock.tick)
	# Whoever is down steers nothing, also not for the moment in which the server has them back in play and they do not know it yet.
	if own.alive == 0:
		c.keys = SlamK.IDLE | c.keys & SlamK.WAIT
	# Only what is held at the bomb goes on, as it does for the server.
	if deaf:
		deaf_steps += 1
		c.keys &= SlamK.IDLE | (SlamK.USE if own.work > 0.0 else 0)
		c.mx = 0.0
		c.my = 0.0
	MatchWire.round_off(c)
	_pending.append(c)
	if _pending.size() > 90:
		_pending.pop_front()
	_sent.append(c.clone())
	_new += 1
	var kick := Vector2(own.kick_y, own.kick_p)
	var cook := own.cook
	var threw := 0
	_step(c, clock.held(c.seq), hits.aim(c.seq))
	view.seats[me].copy_from(own)
	for e in _log.list.duplicate():
		match e.kind:
			SlamK.E_THROW:
				threw = e.b
			SlamK.E_HIT:
				if hits.guess(c.seq, e):
					view.tell(e)
				else:
					_vain = _now
					view.tell(SlamK.at(SlamK.E_SAFE, me, e.b, 0, e.x, e.y, e.z))
			_:
				view.tell(e)
	_toil(c, last.m)
	throws.step(threw, cook)
	_believe()
	# What is given back to the hand is taken off the kick in the picture at the same time, so nothing is seen to jump.
	if _hands.has_method("settle"):
		var back: Vector2 = _hands.call("settle", c, kick, own)
		for p: SlamPlayer in [_before, _older]:
			p.kick_y -= back.x
			p.kick_p -= back.y
	if on_step.is_valid():
		on_step.call(c.seq)

## Sends what is new, and the moves before it once more: one that is lost costs nothing then.
func _post() -> void:
	if _new == 0:
		return
	var many := MatchWire.REPEAT - 1 + _new
	if _sent.size() > many:
		_sent = _sent.slice(-many)
	_new = 0
	_sent[-1].late = heard
	_send.call(MatchWire.pack_commands(_sent))

# ---- Every frame ----

## Before every drawn frame: as many steps as have come due, and then the picture. Nothing happens before the first news.
func frame(now: float, dt: float) -> void:
	_now = maxf(_now, now)
	if last == null:
		return
	clock.frame(now, dt)
	_acc = minf(_acc + dt, SlamK.DT * 6.0)
	while _acc >= SlamK.DT:
		_acc -= SlamK.DT
		_act()
	# A press does not wait for the next step: that one is taken now, and the one after it so much later. The picture goes on evenly all the while.
	if _acc >= 0.0 and "urgent" in _hands and _hands.get("urgent"):
		_acc -= SlamK.DT
		_act()
	_post()
	# After a long stall the news is old: nobody wants a minute of shots in one bang.
	while not _late.is_empty() and _late[0][0] <= clock.tick + 0.5:
		var l: Array = _late.pop_front()
		if clock.tick - l[0] < OLD or MatchHost.LASTS.has(l[1].kind):
			_tell(l[1])
	_fill(dt)

func _fill(dt: float) -> void:
	view.time += dt
	_show_me(dt)
	var r := ClientWalk.around(snaps, clock.tick)
	for i in SlamK.SEATS:
		if i != me:
			_show(i, r, dt)
	_fly(r)
	throws.put(SlamK.DT - _acc)
	view.put_right = fixes
	view.put_right_by = fix_last

## Where we are between two steps, and what the server moved us by, a little later than it happened.
func _show_me(dt: float) -> void:
	soft *= exp(-dt * 13.0)
	var p := view.seats[me]
	p.copy_from(own)
	if "yaw" in _hands:
		p.yaw = _hands.get("yaw")
		p.pitch = _hands.get("pitch")
	if own.alive == 0:
		return
	var a := _before
	var b := own
	var k := _acc / SlamK.DT
	if _acc < 0.0:
		a = _older
		b = _before
		k += 1.0
	p.x = lerpf(a.x, b.x, k) + soft.x
	p.y = lerpf(a.y, b.y, k) + soft.y
	p.z = lerpf(a.z, b.z, k) + soft.z
	if not "yaw" in _hands:
		p.yaw = lerp_angle(a.yaw, b.yaw, k)
		p.pitch = lerpf(a.pitch, b.pitch, k)
	p.height = lerpf(a.height, b.height, k)
	p.ads = lerpf(a.ads, b.ads, k)
	p.sprint = lerpf(a.sprint, b.sprint, k)
	p.kick_p = lerpf(a.kick_p, b.kick_p, k)
	p.kick_y = lerpf(a.kick_y, b.kick_y, k)
	# One that has just been set would look all but run out until the picture has caught up, if it were mixed like a place.
	var more := SlamK.DT - _acc
	if own.reload_t > 0.0:
		p.reload_t = own.reload_t + more
	if own.bolt_t > 0.0:
		p.bolt_t = own.bolt_t + more
	if own.swap_t > 0.0:
		p.swap_t = own.swap_t + more
	if own.melee_t > 0.0:
		p.melee_t = own.melee_t + more
	if own.nade_t > 0.0:
		p.nade_t = own.nade_t + more
	if own.tac_t > 0.0:
		p.tac_t = own.tac_t + more
	if own.mantle_t > 0.0:
		p.mantle_t = own.mantle_t + more
	if own.slide_t > 0.0:
		p.slide_t = own.slide_t + more
	if own.stun_t > 0.0:
		p.stun_t = own.stun_t + more
	if own.safe_t > 0.0:
		p.safe_t = own.safe_t + more

## Somebody else, where the picture is: between two pieces of news, or a little beyond the last.
func _show(i: int, r: ClientWalk.Around, dt: float) -> void:
	var p := view.seats[i]
	var s := r.b.seen[i]
	p.copy_from(s)
	if s.active == 0:
		_walks[i].still()
		return
	var from := r.a.seen[i] if r.a.seen[i].active else s
	var at := _walks[i].go(from, s, r.k, r.late, dt, world)
	p.x = at.x
	p.y = at.y
	p.z = at.z
	if r.k < 1.0 and from != s and not ClientWalk.leapt(from, s):
		var k := r.k
		p.yaw = lerp_angle(from.yaw, s.yaw, k)
		p.pitch = lerpf(from.pitch, s.pitch, k)
		p.height = lerpf(from.height, s.height, k)
		p.ads = lerpf(from.ads, s.ads, k)
		p.sprint = lerpf(from.sprint, s.sprint, k)
		# Written out one by one: asked for by their names these ten took as long as all the rest for everybody.
		if from.reload_t > s.reload_t:
			p.reload_t = lerpf(from.reload_t, s.reload_t, k)
		if from.bolt_t > s.bolt_t:
			p.bolt_t = lerpf(from.bolt_t, s.bolt_t, k)
		if from.swap_t > s.swap_t:
			p.swap_t = lerpf(from.swap_t, s.swap_t, k)
		if from.melee_t > s.melee_t:
			p.melee_t = lerpf(from.melee_t, s.melee_t, k)
		if from.nade_t > s.nade_t:
			p.nade_t = lerpf(from.nade_t, s.nade_t, k)
		if from.tac_t > s.tac_t:
			p.tac_t = lerpf(from.tac_t, s.tac_t, k)
		if from.mantle_t > s.mantle_t:
			p.mantle_t = lerpf(from.mantle_t, s.mantle_t, k)
		if from.slide_t > s.slide_t:
			p.slide_t = lerpf(from.slide_t, s.slide_t, k)
		if from.stun_t > s.stun_t:
			p.stun_t = lerpf(from.stun_t, s.stun_t, k)
		if from.safe_t > s.safe_t:
			p.safe_t = lerpf(from.safe_t, s.safe_t, k)
		if s.work > from.work:
			p.work = lerpf(from.work, s.work, k)
	# Somebody whose end was shown ahead of the picture does not stand up again until it has got there.
	if _fell[i] >= 0:
		if s.alive == 1 and r.b.tick >= _fell[i]:
			_fell[i] = -1
		else:
			p.alive = 0
	# The numbers of the scoreboard are never old.
	var n := last.seen[i]
	p.kills = n.kills
	p.deaths = n.deaths
	p.assists = n.assists
	p.score = n.score
	p.damage = n.damage
	p.obj_a = n.obj_a
	p.obj_b = n.obj_b

## What flies and what stands as smoke. Our own is put there by `throws`.
func _fly(r: ClientWalk.Around) -> void:
	var over := minf(r.late, 6.0) * SlamK.DT
	for k in SlamK.NADES:
		var to := view.projs[k]
		var n := r.b.projs[k]
		if n.on == 0:
			to.on = 0
			continue
		# What has burst is told at once, before the picture gets there.
		if n.kind != SlamK.T_CLOUD and (throws.has(k) or last.projs[k].on == 0 or last.projs[k].kind == SlamK.T_CLOUD):
			to.on = 0
			continue
		to.copy_from(n)
		if n.kind == SlamK.T_CLOUD:
			continue
		var o := r.a.projs[k]
		if o.on == 0 or o.kind != n.kind or absf(o.x - n.x) + absf(o.z - n.z) > 3.0:
			o = n
		to.x = lerpf(o.x, n.x, r.k) + n.vx * over
		to.y = lerpf(o.y, n.y, r.k) + n.vy * over
		to.z = lerpf(o.z, n.z, r.k) + n.vz * over
		to.t = maxf(0.0, lerpf(o.t, n.t, r.k))
