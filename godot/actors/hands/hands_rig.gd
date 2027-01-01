class_name HandsRig
extends Node3D
## Two arms and whatever they hold, in front of an eye at 0 that looks along -z. Every picture follows from the HandsState it is given: `Hands` of client/gfx/hands.ts,
## without the other guns, the core, looking a gun over, and water. What a match has to do with it is in hands.gd.

const DATA := "res://actors/hands/hands_data.tres"
const BEHIND := Vector3(0, -0.05, 0.09)
## How far through a swap one gun makes way for the other. The hands are empty for less than a tenth of a second.
const SWAP := 0.26
const CUTS: PackedStringArray = ["slash", "stab"]
## The device: how long the finger takes from one key to the next, and which keys it goes through (across and down).
const TAP := 0.24
const KEYS: Array[Vector2i] = [Vector2i(1, 1), Vector2i(0, 0), Vector2i(2, 2), Vector2i(1, 0), Vector2i(0, 1), Vector2i(1, 2), Vector2i(2, 0), Vector2i(0, 2)]

var data: HandsData
var guns: Dictionary = {}
## The gun that is up, and its own place in front of the eye.
var gun: HandsGun
var hold := Node3D.new()
var sway := HandsSway.new()
var arms: HandsArms
var blade: HandsBlade
var device: Node3D
## Equipment on its way out of the left hand.
var things := Node3D.new()
var items: Dictionary = {}
var play := HandsPlay.new()
## Which cut the last blow was.
var cuts := 0

var _reach: Array[HandsReach] = [HandsReach.new(HandsArms.RIGHT), HandsReach.new(HandsArms.LEFT)]
## Fingers of a hand that holds no gun, by pose: right, then left.
var _poses: Dictionary = {}
var _from: HandsGun
var _work := 0.0
var _cook := 0.0
var _tap := -1
var _tap_from := Vector3.ZERO
var _tap_to := Vector3.ZERO
var _last_melee := -1.0
var _time := 0.0
var _loads := 0
var _last_reload := -1.0
var _last_swap := -1.0
var _low := 0.0
var _began := 1.0
var _since := 0.0
var _fresh := 9.0
var _rise := 0.0
var _glide := 0.18

func _init() -> void:
	data = load(DATA)
	hold.name = "hold"
	add_child(hold)
	for id: String in data.guns:
		var g := HandsGun.new(int(id), data)
		g.visible = false
		guns[int(id)] = g
		hold.add_child(g)
	var body: Node3D = (load("res://actors/hands/arms.glb") as PackedScene).instantiate()
	add_child(body)
	arms = HandsArms.new(body.find_children("*", "Skeleton3D", true, false)[0], data)
	for p: String in data.poses:
		_poses[p] = [HandsMove.turns((data.poses[p].R as PackedByteArray).to_float32_array()), HandsMove.turns((data.poses[p].L as PackedByteArray).to_float32_array())]
	things.name = "things"
	things.visible = false
	add_child(things)
	for i: String in data.items:
		var o: Node3D = (load("res://actors/hands/%s.glb" % i) as PackedScene).instantiate()
		items[i] = o
		things.add_child(o)
	var knife: Node3D = (load("res://actors/hands/knife.glb") as PackedScene).instantiate()
	knife.name = "knife"
	add_child(knife)
	blade = HandsBlade.new(knife, data)
	add_child(blade.trail)
	device = (load("res://actors/hands/device.glb") as PackedScene).instantiate()
	device.visible = false
	add_child(device)

## Back in play: the gun comes up, and at the start of a round it is made ready with a flourish, unless there is something to do.
func begin(flourish := true) -> void:
	_rise = 1.0
	_fresh = 0.0 if flourish else 9.0
	play.cut()

## Nothing of before is left: somebody else's hands.
func anew() -> void:
	var luck := sway.luck
	sway = HandsSway.new()
	sway.luck = luck
	play = HandsPlay.new()
	_from = null
	for g: HandsGun in guns.values():
		g.visible = false
	gun = null
	_work = 0.0
	_cook = 0.0
	_last_melee = -1.0
	_last_reload = -1.0
	_last_swap = -1.0
	_low = 0.0
	_fresh = 9.0
	_glide = 0.18
	_rise = 0.0

## A blow lands in the step of the key, so the blade is there at once: most of the drawing back is left out, and it is through whoever was hit in the fourth picture.
## The moves also rest a while after the cut. In a fight nobody does, so that part goes by faster.
static func _through(t: float) -> float:
	return 0.08 + t * 1.2 if t < 0.1 else (0.2 + (t - 0.1) * 0.7 if t < 0.25 else minf(1.0, 0.305 + (t - 0.25) * 1.75))

func _act(dt: float, list: Array, t: float, key: String, over := 0.12) -> void:
	var d := HandsPlay.due(list, t)
	play.show(dt, gun, "%d %s %s" % [gun.id, key, d[0]], d[0], d[1], over)

func update(dt: float, s: HandsState) -> void:
	_time += dt
	# The old gun goes down before the new one comes up.
	var want: HandsGun = guns.get(s.gun)
	# Asked again meanwhile, whichever is out turns around where it is.
	if s.swap >= 0.0 and (_last_swap < 0.0 or s.swap < _last_swap - 0.05):
		_began = _low
		_since = s.swap
	_last_swap = s.swap
	if want != null and want != gun:
		if gun != null and s.swap >= 0.0 and s.swap < SWAP:
			_from = gun
		else:
			if gun != null:
				gun.visible = false
			want.visible = true
			if _from != null:
				_began = 1.0
				_since = s.swap
			gun = want
			_from = null
			play.cut()
	else:
		_from = null
	if gun == null:
		return
	var h := gun
	var cooks := s.cook >= 0.0
	var busy := 0.85 if s.reload >= 0.0 or s.nade >= 0.0 or s.melee >= 0.0 or cooks else 0.0

	# What the hands play.
	if s.reload >= 0.0 and s.reload < _last_reload - 0.3 or _last_reload < 0.0:
		_loads += 1
	# A reload cut short by a shot or by aiming: the hand is back on the gun at once.
	if s.reload < 0.0 and _last_reload >= 0.0:
		_glide = 0.1 if _last_reload < 0.95 else 0.18
	_last_reload = s.reload
	_fresh += dt
	_rise = maxf(0.0, _rise - dt / 0.2)
	var still := s.ads < 0.05 and s.sprint < 0.1 and s.melee < 0.0 and s.nade < 0.0 and not cooks and s.shot > 0.3 and s.reload < 0.0
	# The Verdict's bolt, after every shot.
	var turn := (s.shot - 0.09) / 0.98 if h.acts.has("cycle") else 9.0
	if not still or _fresh > 1.25:
		_fresh = 9.0
	var working := turn >= 0.0 and turn < 1.0
	var show: Array = []
	if s.reload >= 0.0 and s.reload < 0.86:
		show = h.loading
	elif working and turn < 0.8:
		show = h.turned
	elif _fresh > 0.2 and _fresh < 1.05:
		show = h.racked
	sway.step(dt, s, h, busy, show)
	var doing := s.reload >= 0.0 or working or _fresh < 9.0
	if s.reload >= 0.0:
		_act(dt, h.acts.empty if s.empty else h.acts.reload, s.reload, "reload%d" % _loads, 0.13)
	elif working:
		_act(dt, h.acts.cycle, turn, "cycle", 0.1)
	elif _fresh < 9.0:
		_act(dt, h.acts.raise, _fresh / 1.25, "raise")
	else:
		var idle: HandsMove = h.moves.idle
		var n := (idle.n - 1) * 2
		var f := fmod(_time * 14.0, n)
		play.show(dt, h, "%d idle idle" % h.id, "idle", f if f < idle.n - 1 else n - f, _glide)
	var r := play.now
	var calm := 1.0 - sway.aim * (0.91 if doing else 1.0)

	# Places away from the gun.
	var right := _reach[0]
	var left := _reach[1]
	right.rest()
	left.rest()
	_work += ((1.0 if s.work > 0.0 else 0.0) - _work) * HandsSwing.part(dt, 11.0)
	_cook += ((1.0 if cooks else 0.0) - _cook) * HandsSwing.part(dt, 24.0)
	var cutting := HandsSwing.hump(s.melee, 0.0, 0.05, 0.52, 0.84) if s.melee >= 0.0 else 0.0
	var throws := maxf(_cook, HandsSwing.hump(s.nade, -_cook, 0.14, 0.55, 0.9) if s.nade >= 0.0 else 0.0)
	var climbs := HandsSwing.hump(s.mantle, 0.0, 0.18, 0.7, 1.0) if s.mantle >= 0.0 else 0.0
	var one := maxf(maxf(cutting, throws), climbs)
	var way: Dictionary = data.items[s.item]
	var in_hand := throws > 0.01 and left.using(way, data.leaves, s.item == "frag", s.nade, _cook, maxf(s.cook, 0.0) if cooks else 0.0)
	if climbs > 0.0:
		left.climbing(s.mantle)
	if _work > 0.01:
		_toil(right, left, s)
	device.visible = _work > 0.05
	things.visible = in_hand
	for i: String in items:
		(items[i] as Node3D).visible = i == s.item

	# The gun.
	_low = 0.0 if s.swap < 0.0 else (lerpf(_began, 1.0, pow(clampf((s.swap - _since) / (SWAP - _since), 0.0, 1.0), 2.0)) if _from != null else _began * pow(1.0 - HandsSwing.ramp(s.swap, _since, 0.86), 1.5))
	var down := maxf(maxf(_low, _work * 1.4), _rise * _rise)
	var g_at := sway.at + sway.turn * (r.gun * calm)
	var g_turn := sway.turn * (r.gun_turn if calm >= 1.0 else r.gun_turn.slerp(Quaternion.IDENTITY, 1.0 - calm))
	hold.visible = _work < 0.97
	# With one hand the gun hangs a little lower and further out, and out of the way of what the other one does.
	if one > 0.0:
		var k := one * (1.0 - sway.aim * 0.7)
		var low := maxf(maxf(cutting, throws * 0.8), climbs)
		g_at.x += k * (0.012 + low * 0.03)
		g_at.y -= k * (0.004 + low * 0.045)
		g_turn = HandsSwing.tilt(-0.02 * k - low * 0.1, -low * 0.22, -0.1 * k - low * 0.16) * g_turn
	if down > 0.0:
		g_at.y -= down * 0.24
		g_at.x += down * 0.02
		g_turn = HandsSwing.tilt(-down * 0.75, down * 0.3, 0.0) * g_turn
	g_turn = g_turn.normalized()
	hold.transform = Transform3D(Basis(g_turn), g_at)
	_parts(h, s)

	# The knife changes its cut every time.
	if s.melee >= 0.0 and _last_melee < 0.0:
		cuts += 1
		sway.swung(-1.0 if cuts % 2 else 1.0)
	_last_melee = s.melee
	blade.root.visible = cutting > 0.02 and not (s.melee > 0.5 and cutting < 0.5)
	if cutting > 0.0:
		blade.cut(CUTS[cuts % CUTS.size()], _through(s.melee), HandsSwing.hump(s.melee, 0.04, 0.09, 0.15, 0.36))
	else:
		blade.trail.visible = false

	for side: int in [HandsArms.RIGHT, HandsArms.LEFT]:
		var is_right := side == HandsArms.RIGHT
		var wrist := g_turn * ((r.right + play.right) if is_right else (r.left + play.left)) + g_at
		var hand := g_turn * (r.right_turn if is_right else r.left_turn)
		var bend := r.right_bend if is_right else r.left_bend
		# Shoulders go along with the gun about halfway: arms stay as they were made, and still belong to a body.
		var hung := h.shoulder_r if is_right else h.shoulder_l
		var shoulder := (sway.turn * hung + sway.at + BEHIND).lerp(hung + h.hip + BEHIND, 0.35 + sway.gait.run * 0.45)
		shoulder.y -= 0.24 if h.kind == "pistol" else 0.07 * sway.aim + (0.22 * sway.shown if is_right else 0.0)
		var along := h.arm_r if is_right else h.arm_l
		if along != Vector3.ZERO:
			bend = bend.slerp(arms.bent(side, hand, g_turn * along), 1.0 if is_right else play.home)
		var there := _reach[side]
		if there.k > 0.0:
			var turned := arms.aim(side, there.f, there.u)
			wrist = wrist.lerp(there.wrist, there.k)
			bend = bend.slerp(arms.bent(side, turned, there.fore), there.k)
			hand = hand.slerp(turned, there.k)
			shoulder = shoulder.lerp(there.from, there.k)
		var armed := 0.0 if is_right else cutting
		if armed > 0.0:
			wrist = wrist.lerp(blade.wrist, armed)
			hand = hand.slerp(blade.turn, armed)
			bend = bend.slerp(blade.bend, armed)
			shoulder = shoulder.lerp(Vector3(-0.17, -0.21, 0.1), armed)
			# The knife is put away below the picture, and the hand comes back to the gun without it.
			if s.melee > 0.5:
				wrist.y -= sin(cutting * PI) * 0.26
		arms.place(side, wrist, hand.normalized(), bend.normalized(), shoulder, (HandsArms.BODY[side] + Vector3(0.0, -0.22 if h.kind == "pistol" else 0.0, 0.0)).lerp(there.body, there.k))
		if armed > 0.0:
			blade.held(wrist, hand)
		if not is_right and in_hand:
			var at: Vector3 = way.lies.at
			var q := hand * arms.limbs[side].frame.inverse()
			things.transform = Transform3D(Basis(q * Quaternion.from_euler(way.lies.turn)), q * Vector3(at.z, -at.y, -at.x) + wrist)
		var f: Array[Quaternion] = r.digits.slice(side * 16, side * 16 + 16)
		if there.k > 0.0:
			_mingle(f, _poses[there.pose][side], there.k * (1.0 - there.mixed))
			if there.mixed > 0.0:
				_mingle(f, _poses[there.then][side], there.k * there.mixed)
		if armed > 0.0:
			_mingle(f, blade.fingers, armed)
		arms.fingers(side, f)

## Brings 16 finger turns toward others.
static func _mingle(out: Array[Quaternion], to: Array[Quaternion], k: float) -> void:
	for i in 16:
		out[i] = out[i].slerp(to[i], k)

static func _key(n: int, last: bool) -> Vector3:
	var k := Vector2i(2, 3) if last else KEYS[n % 8]
	return Vector3(-0.0225 + k.x * 0.0225, 0.022, 0.012 + k.y * 0.0155)

## The device in the left hand, and the right forefinger at its keys.
func _toil(right: HandsReach, left: HandsReach, s: HandsState) -> void:
	var k := _work
	var t := _time
	var n := floori(t / TAP)
	var part := fmod(t, TAP) / TAP
	var root := Vector3(-0.03 + sin(t * 1.3) * 0.002, -0.1 - (1.0 - k) * 0.25 + sin(t * 1.9) * 0.002, -0.36)
	var turn := HandsSwing.tilt(0.92, 0.12, 0.05)
	device.transform = Transform3D(Basis(turn), root)
	if n != _tap:
		_tap = n
		_tap_from = _tap_to
		_tap_to = _key(n, s.work > 0.93)
	var key := _tap_from.lerp(_tap_to, HandsSwing.ramp(part, 0.0, 0.55))
	key.y += 0.02 * (1.0 - HandsSwing.hump(part, 0.5, 0.72, 0.78, 1.0))
	key = turn * key + root
	var f := Vector3(-0.72, -0.1, -0.72).normalized()
	var u := Vector3(0.12, 1.0, -0.28).normalized()
	right.go(k, key - f * 0.172 + u * 0.022, f, u, Vector3(-0.46, 0.85, -0.62), "point")
	left.go(k, turn * Vector3(-0.05, -0.036, 0.03) + root + Vector3(-0.045, -0.018, 0.05), Vector3(0.85, 0.15, -0.75), Vector3(-0.25, -1.0, -0.42), Vector3(0.75, 0.5, -0.7), "claw")

## Bolt, slide, trigger, and the magazine that goes along with the left hand.
func _parts(h: HandsGun, s: HandsState) -> void:
	var r := play.now
	var fire := exp(-s.shot * 26.0)
	var open := 1.0 if s.empty and s.reload < 0.0 else fire
	# What is pulled by hand and what the shot throws back are two things on some guns.
	if h.parts.has("handle"):
		h.go("handle", r.bolt)
		h.go("bolt", maxf(r.bolt, open))
	elif h.acts.has("cycle"):
		var b := data.bolt
		var turned: float = HandsSwing.hump(play.frame, b.up[0], b.up[1], b.down[0], b.down[1]) * b.part if play.move == b.move else 0.0
		h.go("bolt", turned + r.bolt * (1.0 - b.part))
	else:
		h.go("bolt", maxf(r.bolt, open))
	h.go("slide", maxf(r.slide, open))
	h.go("trigger", exp(-s.shot * 12.0))
	h.carry(r.held, r.held_turn)
