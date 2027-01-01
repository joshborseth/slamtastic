class_name HudFrame
extends RefCounted
## What the HUD shows in one picture, read from the `MatchView` and nowhere else: client/match/screen.ts. The parts draw from this.

## Whose a place is.
enum { OPEN, OURS, THEIRS, FIGHT }

## Something worth finding in the world: a place, or the bomb.
class Mark:
	var id: String
	var at: Vector3
	var icon: String
	var tone: int = OPEN
	var label: String = ""
	## Stands instead of the sign.
	var letter: String = ""
	## How much of the ring around it is full, or below zero for no ring, and into how many pieces the ring falls.
	var part: float = -1.0
	var pieces: int = 1
	## A friend carries it, so it stands over their name and needs no words.
	var borne: bool = false
	## We stand in it.
	var here: bool = false
	## The maps show the place itself.
	var area: bool = false
	var far: float = 0.0

## A place the match is about, as the maps show it. `on`: 2 it counts now, 1 it is the next one.
class Place:
	var x: float
	var z: float
	var w: float
	var d: float
	var label: String
	var name: String
	var tone: int = OPEN
	var on: int = 0

class Mate:
	var seat: int
	var up: bool
	var hp: float
	var me: bool
	var carry: bool

class Zone:
	var letter: String
	## How much of it is taken, 0 to 1.
	var done: float
	var tone: int
	var here: bool

## From how many seconds before it moves the next hill is shown in the world: nobody new goes to the old one.
const SCRAP := 10.0

var view: MatchView
var map: SlamMapData
var m: SlamMatch
## Whose eyes we look through, and whether those are our own and up.
var p: SlamPlayer
var eyes: int = -1
var mine: bool = false
## We ourselves are up. Whoever only watches counts as up while there are eyes to look through.
var alive: bool = false
var over: bool = false
## Which side is ours, 0 or 1. Whoever watches has the first.
var side: int = 0
var us: int = 0
var them: int = 0
var limit: int = 0
var clock: float = 0.0
var clock_text: String = ""
var urgent: bool = false
## The bomb burns: the clock is its own.
var bomb: bool = false
## "", "ours", "theirs" or "final": who can end the match now.
var stake: String = ""
var rounds: bool = false
var attack: bool = false
var ours: Array[Mate] = []
var theirs: Array[Mate] = []
var up_ours: int = 0
var up_theirs: int = 0
## The line below the clock, for the modes that have no bar of their own.
var status: String = ""
var status_icon: String = ""
var status_tone: int = OPEN
var status_time: String = ""
var status_part: float = 0.0
## We stand where it matters.
var inside: bool = false
## Hardpoint: the seconds the hill still has, and the numbers of this one and the next.
var left: float = 0.0
var hill: int = 0
var next: int = 0
var zones: Array[Zone] = []
var lives: Vector2i = Vector2i.ZERO
var marks: Array[Mark] = []
var places: Array[Place] = []
var place: String = ""
## What can be done right here, and how far it is done, or -1.
var prompt: String = ""
var hold: float = -1.0
## A fight for a round that only one of ours is still in, against so many.
var alone: int = 0
var carrier: int = 99

# The camera.
var _eye: Transform3D = Transform3D.IDENTITY
## Tangent of half the field of view, upright.
var _tan: float = 0.7
var fov: float = 70.0

var _places_of: SlamMapData
var _places_mode: int = -1
var _spots: Dictionary = {}
var _asked: Vector3 = Vector3.INF
var _crew: Array[Mate] = []

## Throws away what was built for the last map.
func clear() -> void:
	_asked = Vector3.INF
	_places_of = null
	_places_mode = -1

func look(camera: Camera3D) -> void:
	if camera != null:
		_eye = camera.global_transform.orthonormalized()
		fov = camera.fov
	elif p != null:
		_eye = Transform3D(Basis.from_euler(Vector3(p.pitch, p.yaw, 0.0)), p.eye())
		fov = 70.0
	_tan = tan(deg_to_rad(fov) * 0.5)

## Where a place stands in the picture: x and y from -1 to 1, y up, and z is how far ahead it is, below zero behind us.
func seen(at: Vector3) -> Vector3:
	return project(_eye, _tan, HudInk.W / HudInk.H, at)

static func project(eye: Transform3D, half: float, wide: float, at: Vector3) -> Vector3:
	var q := eye.affine_inverse() * at
	var deep := maxf(absf(q.z), 0.001)
	return Vector3(q.x / (deep * half * wide), q.y / (deep * half), -q.z)

## Where the next shot goes, as an offset from the middle of the screen: the camera may not follow every kick of the gun.
func aim() -> Vector2:
	var yaw := p.yaw + p.kick_y
	var pitch := p.pitch + p.kick_p
	var way := Vector3(-sin(yaw) * cos(pitch), sin(pitch), -cos(yaw) * cos(pitch))
	var at := seen(_eye.origin + way * 100.0)
	# A camera that looks somewhere else altogether has no aim to show.
	if at.z <= 0.0 or absf(at.x) > 0.35 or absf(at.y) > 0.5:
		return Vector2.ZERO
	return Vector2(at.x * HudInk.W, -at.y * HudInk.H) * 0.5

static func clock_of(seconds: float) -> String:
	var s := maxi(0, ceili(seconds - 0.0001))
	return "%d:%02d" % [s / 60, s % 60]

static func in_spot(s: SlamSpot, x: float, y: float, z: float) -> bool:
	return absf(x - s.x) < s.sx and absf(z - s.z) < s.sz and y > s.y - 0.6 and y < s.y + s.sy

## Who can end the match with the next point or round. shared/modes.ts `stakeOf`.
static func stake_of(mode: int, a: int, b: int, most: int, extra: bool) -> String:
	if extra:
		return "final"
	if most <= 0:
		return ""
	var need := 15 if mode == SlamK.M_ZONE else 1
	var x := a >= most - need
	var y := b >= most - need
	return "final" if x and y else "ours" if x else "theirs" if y else ""

static func in_rounds(mode: int) -> bool:
	return mode == SlamK.M_FUSE or mode == SlamK.M_CTRL

func spots(kind: int) -> Array:
	return _spots.get(kind, [])

func team_of(seat: int) -> int:
	return view.seats[seat].team if seat >= 0 and seat < SlamK.SEATS else -1

func name_of(seat: int) -> String:
	return view.names[seat] if seat >= 0 and seat < view.names.size() else ""

func _tone(team: int) -> int:
	return OURS if team == side else THEIRS

func read(v: MatchView, camera: Camera3D) -> void:
	view = v
	map = v.map
	m = v.m
	side = v.seats[v.me].team if v.me >= 0 else 0
	eyes = v.eyes if v.eyes >= 0 and v.eyes < SlamK.SEATS else -1
	p = v.seats[eyes] if eyes >= 0 else (v.seats[v.me] if v.me >= 0 else null)
	mine = eyes >= 0 and eyes == v.me
	alive = (v.seats[v.me].alive == 1) if v.me >= 0 else eyes >= 0
	look(camera)
	over = m.phase == 3
	us = v.ours()
	them = v.theirs()
	limit = m.limit
	rounds = in_rounds(m.mode)
	attack = m.attack == side
	carrier = m.thing_by if m.mode == SlamK.M_FUSE and m.thing == 1 else 99
	bomb = m.mode == SlamK.M_FUSE and m.thing == 3 and m.phase == 1
	clock = m.thing_t if bomb else m.clock
	clock_text = clock_of(clock)
	urgent = bomb or (m.clock < 30.0 and m.phase == 1)
	stake = "" if m.mode == SlamK.M_TEAM and m.overtime == 1 else stake_of(m.mode, us, them, limit, m.overtime == 1)
	_crews()
	_fill_places()
	marks.clear()
	zones.clear()
	status = ""
	status_time = ""
	status_part = 0.0
	inside = false
	# It takes a while to ask, and nobody is somewhere else after half a step.
	if map == null or p == null:
		place = ""
		_asked = Vector3.INF
	elif _asked.distance_squared_to(Vector3(p.x, p.y, p.z)) > 0.1:
		_asked = Vector3(p.x, p.y, p.z)
		place = map.call_at(p.x, p.y, p.z) if not map.calls.is_empty() else ""
	match m.mode:
		SlamK.M_ZONE: _hardpoint()
		SlamK.M_FUSE: _bomb()
		SlamK.M_CTRL: _control()
		SlamK.M_TEAM: _deathmatch()
	_prompt()
	alone = up_theirs if m.mode == SlamK.M_FUSE and m.phase == 1 and v.me >= 0 and alive and ours.size() > 1 and up_ours == 1 else 0

func _crews() -> void:
	ours.clear()
	theirs.clear()
	up_ours = 0
	up_theirs = 0
	while _crew.size() < SlamK.SEATS:
		_crew.append(Mate.new())
	for pass_ in 2:
		for i in SlamK.SEATS:
			var q := view.seats[i]
			# Ourselves first, then by seat.
			if q.active == 0 or (i == view.me) != (pass_ == 0):
				continue
			var x := _crew[i]
			x.seat = i
			x.up = q.alive == 1
			x.hp = q.hp
			x.me = i == view.me
			var friend := q.team == side
			# Who of theirs has the bomb is for them to know.
			x.carry = friend and i == carrier
			if friend:
				ours.append(x)
				up_ours += int(x.up)
			else:
				theirs.append(x)
				up_theirs += int(x.up)

func _fill_places() -> void:
	if map == _places_of and m.mode == _places_mode:
		for q in places:
			q.on = 0
			q.tone = OPEN
		return
	_places_of = map
	_places_mode = m.mode
	places.clear()
	_spots.clear()
	if map == null:
		return
	for s in map.spots:
		(_spots.get_or_add(s.kind, []) as Array).append(s)
	var kind := {SlamK.M_ZONE: SlamK.S_HILL, SlamK.M_FUSE: SlamK.S_SITE, SlamK.M_CTRL: SlamK.S_CONTROL}.get(m.mode, 0) as int
	var called: PackedStringArray = map.zones if kind == SlamK.S_HILL else map.sites if kind == SlamK.S_SITE else map.points
	var i := 0
	for s: SlamSpot in spots(kind):
		var q := Place.new()
		q.x = s.x
		q.z = s.z
		q.w = s.sx
		q.d = s.sz
		q.label = str(i + 1) if kind == SlamK.S_HILL else "AB"[i % 2]
		q.name = called[i] if i < called.size() else ""
		places.append(q)
		i += 1

func _mark(id: String, at: Vector3, icon: String, tone: int, label: String) -> Mark:
	var q := Mark.new()
	q.id = id
	q.at = at
	q.icon = icon
	q.tone = tone
	q.label = label
	q.far = at.distance_to(_eye.origin)
	marks.append(q)
	return q

## Signs stand this high over the middle of a place.
static func _over(s: SlamSpot) -> Vector3:
	return Vector3(s.x, s.y + 2.2, s.z)

func _stands(s: SlamSpot) -> bool:
	return p != null and p.alive == 1 and in_spot(s, p.x, p.y, p.z)

func _hardpoint() -> void:
	var list := spots(SlamK.S_HILL)
	hill = m.zone
	left = maxf(0.0, m.zone_t)
	next = (m.zone + 1) % maxi(1, list.size())
	status_tone = OPEN if m.zone_team > 2 else FIGHT if m.zone_team == 2 else _tone(m.zone_team)
	status_icon = ["zone", "defend", "attack", "fight"][status_tone]
	status = places[hill].name if hill < places.size() else ""
	if hill >= list.size():
		return
	inside = _stands(list[hill])
	var q := _mark("zone", _over(list[hill]), status_icon, status_tone, "Contested" if status_tone == FIGHT else status)
	q.part = left / SlamK.HILL
	q.here = inside
	q.area = true
	places[hill].on = 2
	places[hill].tone = status_tone
	if list.size() > 1:
		places[next].on = 1
		if left <= SCRAP:
			var n := _mark("next", _over(list[next]), "zone", OPEN, "Next in %d" % ceili(left))
			n.letter = str(next + 1)
			n.area = true

func _bomb() -> void:
	status_icon = "attack" if attack else "defend"
	status_tone = THEIRS if attack else OURS
	# Between two rounds there is nothing to plant and no bomb to run from.
	if m.phase == 2:
		return
	var planted := m.thing == 3
	var at := Vector3(m.thing_x, m.thing_y + 0.6, m.thing_z)
	var i := 0
	for s: SlamSpot in spots(SlamK.S_SITE):
		if planted:
			if i == m.site:
				places[i].on = 1
				places[i].tone = FIGHT
		else:
			var q := _mark("site%d" % i, _over(s), status_icon, status_tone, "Plant" if attack else "Defend")
			q.letter = "AB"[i % 2]
			q.area = true
			places[i].on = 2
			places[i].tone = status_tone
		i += 1
	var worker := m.worker if m.worker < SlamK.SEATS and team_of(m.worker) == side else -1
	if planted:
		_mark("bomb", at, "bomb", FIGHT, "Defend" if attack else "Defuse").part = m.thing_t / SlamK.BOMB
		status = "Bomb at %s" % "AB"[m.site % 2]
		status_icon = "bomb"
		status_tone = FIGHT
		status_part = m.thing_t / SlamK.BOMB
	elif attack and carrier != eyes:
		var held := carrier < SlamK.SEATS
		if held:
			var o := view.seats[carrier]
			at = Vector3(o.x, o.y + o.height + 0.3, o.z)
		_mark("bomb", at, "bomb", OURS, "Escort" if held else "Bomb").borne = held
	if not planted:
		if not attack:
			status = "Defend A and B"
		elif carrier == view.me and view.me >= 0:
			status = "You have the bomb"
		elif m.thing == 2:
			status = "Pick up the bomb"
			status_icon = "bomb"
			status_tone = FIGHT
		else:
			status = "%s has the bomb" % name_of(carrier) if carrier < SlamK.SEATS else "Plant at A or B"
	if worker >= 0:
		status = ("Planting" if attack else "Defusing") if worker == view.me else "%s is %s" % [name_of(worker), "planting" if attack else "defusing"]
		status_tone = OURS

func _control() -> void:
	lives = Vector2i(m.lives_b, m.lives_a) if side == 1 else Vector2i(m.lives_a, m.lives_b)
	var taker := OURS if attack else THEIRS
	var list := spots(SlamK.S_CONTROL)
	for k in 2:
		var q := Zone.new()
		var at := m.at_b if k == 1 else m.at_a
		q.letter = "AB"[k]
		q.done = m.cap_b if k == 1 else m.cap_a
		q.tone = taker if q.done >= 1.0 else FIGHT if at == 2 else taker if at == m.attack else OPEN
		zones.append(q)
		if k >= list.size():
			continue
		q.here = _stands(list[k])
		places[k].on = 0 if q.done >= 1.0 else 2
		places[k].tone = q.tone
		if q.done >= 1.0:
			continue
		inside = inside or q.here
		var words := "Contested" if at == 2 else ("Capturing" if attack else "Losing") if at == m.attack else "Take" if attack else "Defend"
		var n := _mark("post%d" % k, _over(list[k]), "attack" if attack else "defend", (THEIRS if attack else OURS) if q.tone == OPEN else q.tone, words)
		n.letter = q.letter
		n.part = q.done
		n.pieces = int(SlamK.PARTS)
		n.here = q.here
		n.area = true

func _deathmatch() -> void:
	var top := maxi(us, them)
	var go := limit - top
	status_icon = "skull"
	status_tone = FIGHT if m.overtime == 1 else OURS if us > them else THEIRS if us < them else OPEN
	status = "Next kill wins" if m.overtime == 1 else "First to %d" % limit if top == 0 else "Tied" if us == them else "%s by %d" % ["Winning" if us > them else "Losing", absi(us - them)]
	status_time = "%d to go" % go if top > 0 and go > 1 and go <= 10 and m.overtime == 0 else ""

func _prompt() -> void:
	prompt = ""
	hold = -1.0
	if p == null or p.alive == 0 or eyes < 0 or m.mode != SlamK.M_FUSE or m.phase != 1:
		return
	if m.thing == 1 and m.thing_by == eyes:
		for s: SlamSpot in spots(SlamK.S_SITE):
			if in_spot(s, p.x, p.y, p.z):
				prompt = "Planting" if p.work > 0.0 else "Hold to plant"
	elif m.thing == 3 and p.team != m.attack and Vector2(p.x - m.thing_x, p.z - m.thing_z).length() < 1.6 and absf(p.y - m.thing_y) < 1.2:
		prompt = "Defusing" if p.work > 0.0 else "Hold to defuse"
	# Of somebody else only what they do, not what they could.
	if not mine and p.work <= 0.0:
		prompt = ""
	hold = p.work if prompt != "" else -1.0
