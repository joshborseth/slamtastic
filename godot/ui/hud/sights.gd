class_name HudSights
extends HudPart
## The middle of the screen: the crosshair, the mark of a hit, where it hurts from, and grenades that lie near. client/hud/body.ts.
## The middle belongs to the enemy: whatever has to stand near it is small and gone at once.

const TICKS: Array[Vector2] = [Vector2(1, 1), Vector2(1, -1), Vector2(-1, 1), Vector2(-1, -1)]
const BARS: Array[Vector2] = [Vector2(1, 0), Vector2(-1, 0)]
## What a hit was.
enum { BODY, HEAD, DEAD, DEAD_HEAD, MATE, VAIN }

class Hurt:
	var yaw: float
	var age: float
	var power: float

class Near:
	var yaw: float
	var far: float

var cross := HudCross.new()
## The sniper's sight is at the eye.
var scope: bool = false
var hit_age: float = 9.0
var kind: int = BODY
var hurts: Array[Hurt] = []
var _shown: float = 0.0
var _gap: float = 20.0
var _for: int = -1

## Somebody else's eyes have their own wounds. Before anything that happens is told, or the first shot would be lost.
func watch() -> void:
	if _for != f.eyes:
		_for = f.eyes
		clear()

func clear() -> void:
	hit_age = 9.0
	hurts.clear()

func hit(head: bool, dead: bool) -> void:
	# The shot that did it is not covered by another one in the same breath.
	if hit_age < 0.2 and (kind == DEAD or kind == DEAD_HEAD) and not dead:
		return
	hit_age = 0.0
	kind = (DEAD_HEAD if head else DEAD) if dead else (HEAD if head else BODY)

## It met one of ours: two level bars in our own colour, nothing like the mark of a hit.
func friend() -> void:
	hit_age = 0.0
	kind = MATE

## A round that met somebody who cannot be hurt yet.
func blocked() -> void:
	if hit_age < 0.16 and kind != VAIN:
		return
	hit_age = 0.0
	kind = VAIN

## From where it hurt, and how much. Shots from one side stay one mark.
func hurt(yaw: float, power: float) -> void:
	for h in hurts:
		if absf(angle_difference(h.yaw, yaw)) < 0.3:
			h.power = minf(1.0, h.power * maxf(0.0, 1.0 - h.age) + power)
			h.yaw = yaw
			h.age = 0.0
			return
	var n := Hurt.new()
	n.yaw = yaw
	n.power = power
	hurts.append(n)
	if hurts.size() > 4:
		hurts.pop_front()

func paint(dt: float) -> void:
	hit_age += dt
	for h in hurts:
		h.age += dt
	while not hurts.is_empty() and hurts[0].age > 2.0:
		hurts.pop_front()
	var p := f.p
	if p == null or f.eyes < 0 or p.alive == 0:
		hit_age = 9.0
		hurts.clear()
		return
	if scope:
		_lines()
	_wounds()
	_grenades()
	_sights(dt)

func _sights(dt: float) -> void:
	var E := HudInk.E
	var p := f.p
	var at := f.aim() + Vector2(HudInk.W, HudInk.H) * 0.5
	var wish := 0.0 if scope or p.ads > 0.6 else maxf(0.0, 1.0 - p.sprint * (0.75 if cross.moves else 0.4) - p.ads * 1.4)
	_shown = HudInk.part(_shown, wish, dt, 40.0 if wish < _shown else 22.0)
	_gap = HudInk.part(_gap, minf(HudInk.H * 0.3, HudCross.gap_of(SlamGuns.cone(p, p.gun()), f.fov, HudInk.H)), dt, 45.0)
	if _shown > 0.02:
		cross.draw(d, at.x, at.y, _gap, _shown)
	if p.cook > 0.0 and p.lethal == SlamK.FRAG:
		HudCross.cook(d, at.x, at.y, clampf(p.cook / SlamK.FUSE, 0.0, 1.0))
	# A hit is four ticks: white, mint for the head, red and larger when they went down. Full size in the very frame of the shot, and gone before it is in the way.
	var dead := kind == DEAD or kind == DEAD_HEAD
	var full := 0.12 if dead else 0.07
	var long := 0.35 if dead else 0.3 if kind == MATE else 0.16
	var age := hit_age - dt
	if age > long:
		return
	var a := 1.0 if age < full else 1.0 - (age - full) / (long - full)
	var s: float = E * (1.0 + 0.35 * maxf(0.0, 1.0 - age / 0.05)) * {DEAD: 1.12, DEAD_HEAD: 1.12, MATE: 1.3, VAIN: 0.72}.get(kind, 1.0)
	var thick := maxf(2.0 * HudInk.real, (0.21 if dead else 0.19 if kind == HEAD else 0.16) * E)
	var c: Color = {BODY: HudInk.WHITE, HEAD: HudInk.HOT, MATE: HudInk.ours, VAIN: HudInk.DULL}.get(kind, HudInk.RED)
	for layer in 2:
		var w := 2.0 * HudInk.px() if layer == 0 else 0.0
		for way: Vector2 in (BARS if kind == MATE else TICKS):
			var x := at + way * (0.44 * s - w * 0.35)
			var y := at + way * (0.98 * s + w * 0.35)
			d.line(x.x, x.y, y.x, y.y, thick + w, Color.BLACK if layer == 0 else c, 0.55 * a if layer == 0 else a)
	if kind == DEAD_HEAD:
		var k := age / long
		var r := (0.7 + 1.1 * HudInk.ease_(k)) * E
		d.arc(at.x, at.y, r, r + 0.12 * E, 0.0, 4.0, HudInk.RED, 1.0 - k)

func prepare() -> void:
	var E := HudInk.E
	HudCross.prepare()
	for i in 33:
		var k := i / 32.0
		# A head that went down, and a wound of each strength on its way in.
		var r := (0.7 + 1.1 * k) * E
		HudInk.ring(r, r + 0.12 * E, 4.0)
		for hard in STRENGTHS + 1:
			_wound(hard / float(STRENGTHS), 1.0 + 0.09 * k, func(r0: float, r1: float, half: float, _c: Color, _a: float, soft: float) -> void: HudInk.ring(r0, r1, half, soft, true))
	for beat: float in [1.0, 1.12]:
		HudInk.ring(1.27 * E * beat, 1.4 * E * beat, 4.0)

## So many steps from the lightest wound to the hardest: in between nobody sees a difference, and each has a shape of its own.
const STRENGTHS := 8

## The two arcs of one: a dark one under the red.
static func _wound(hard: float, out: float, put: Callable) -> void:
	var E := HudInk.E
	var q := minf(15.4 * E, HudInk.H * 0.33) * out
	var t := (0.34 + 0.42 * hard) * E
	var half := deg_to_rad(23.0 + 9.0 * hard)
	put.call(q - t * 1.35, q + t * 1.35, half * 1.1, Color("240200"), 0.42, t * 0.9)
	put.call(q - t * 0.5, q + t * 0.5, half, HudInk.RED, 1.0, 1.5 * HudInk.real)

## Red arcs far enough out to leave the fight in the middle free. The harder the hit, the thicker.
func _wounds() -> void:
	for h in hurts:
		if h.age > 1.6:
			continue
		var a := 1.0 if h.age < 0.9 else 1.0 - (h.age - 0.9) / 0.7
		var mid := -(h.yaw - f.p.yaw) - PI / 2.0
		_wound(snappedf(h.power, 1.0 / STRENGTHS), 1.0 + 0.09 * (1.0 - HudInk.ease_(h.age / 0.14)), func(r0: float, r1: float, half: float, c: Color, k: float, soft: float) -> void:
			d.arc(HudInk.W * 0.5, HudInk.H * 0.5, r0, r1, mid, half, c, k * a, soft, true))

## Which grenades can hurt us: one of theirs, one of a friend's where that hurts too, or our own once it is no longer on its way. One behind a wall is told only while it still flies.
func near() -> Array[Near]:
	var out: Array[Near] = []
	var p := f.p
	for n in f.view.projs:
		if n.on == 0 or n.kind != SlamK.T_FRAG or n.by >= SlamK.SEATS:
			continue
		var fast := Vector3(n.vx, n.vy, n.vz).length()
		if fast > 8.0 if n.by == f.eyes else (f.team_of(n.by) == p.team and f.m.ff == 0):
			continue
		var way := Vector3(p.x - n.x, p.y + 1.0 - n.y, p.z - n.z)
		var far := way.length()
		if far > 7.5:
			continue
		if far > 0.5 and fast < 3.0 and f.map != null and f.map.world != null:
			way /= far
			var h := SlamWorld.cast(f.map.world, n.x, n.y + 0.1, n.z, way.x, way.y, way.z, far, 0)
			if h.hit == 1 and h.t < far - 0.4:
				continue
		var q := Near.new()
		q.yaw = atan2(-(n.x - p.x), -(n.z - p.z))
		q.far = far
		out.append(q)
	return out

## A grenade lies near: its sign at the edge of the middle, on the side it lies. Red when it is close enough to kill.
func _grenades() -> void:
	var E := HudInk.E
	var r := minf(10.6 * E, HudInk.H * 0.24)
	for g in near():
		var kill := g.far < 3.0
		var mid := -(g.yaw - f.p.yaw) - PI / 2.0
		var way := Vector2.from_angle(mid)
		var at := Vector2(HudInk.W, HudInk.H) * 0.5 + way * r
		var a := minf(1.0, (7.6 - g.far) / 0.8)
		var beat := 1.12 if kill else 1.0
		var c := HudInk.ALARM if kill else HudInk.WHITE
		d.arc(at.x, at.y, 0.0, 1.3 * E * beat, 0.0, 4.0, Color("4a0a02") if kill else HudInk.NIGHT, 0.78 * a)
		d.arc(at.x, at.y, 1.27 * E * beat, 1.4 * E * beat, 0.0, 4.0, c, a)
		d.sign_("frag", at.x, at.y, 1.7 * E * beat, HudInk.WHITE, a, 0.0)
		d.sign_("dart", at.x + way.x * 2.05 * E * beat, at.y + way.y * 2.05 * E * beat, 0.9 * E, c, a, 1.0, mid + PI / 2.0)

## The fine lines of the sniper's sight. The dark around them is a shader of its own (lens.gdshader).
func _lines() -> void:
	var x := HudInk.W * 0.5
	var y := HudInk.H * 0.5
	var u := HudInk.H * 0.0042
	var thin := maxf(HudInk.real, 0.26 * u)
	var c := Color("060606")
	for way: Vector2 in [Vector2(-1, 0), Vector2(1, 0), Vector2(0, 1)]:
		d.line(x + way.x * 13.0 * u, y + way.y * 13.0 * u, x + way.x * 78.0 * u, y + way.y * 78.0 * u, 1.5 * u, c)
		d.line(x + way.x * 3.0 * u, y + way.y * 3.0 * u, x + way.x * 13.0 * u, y + way.y * 13.0 * u, thin, c)
	d.line(x, y - 78.0 * u, x, y - 3.0 * u, thin, c)
	for o: Array in [[9.5, 1.8, 1.3], [6.5, 1.3, 1.8]]:
		for s: float in [-1.0, 1.0]:
			d.line(x + s * o[0] * u, y - o[1] * u, x + s * o[0] * u, y + o[1] * u, thin, c)
		d.line(x - o[2] * u, y + o[0] * u, x + o[2] * u, y + o[0] * u, thin, c)
	d.arc(x, y, 0.0, 0.7 * u, 0.0, 4.0, Color("ff2a14"))
