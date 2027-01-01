class_name Hands
extends Node3D
## The arms and the gun in first person: what `view.eyes` sees of themselves. Add it as a child of the camera and call `attach(view)`; everything else it reads for itself.
## client/match/eyes.ts and pov.ts tell the original's hands what these here find out in `_read`; the hands themselves are HandsRig, held to the original by tests/hands.
##
## They are drawn through a lens of their own (54 degrees from the hip, 36 on the sights) in the vertex shader, see shaders/lens.gdshaderinc. A SubViewport would do that
## as well, but would cost a second picture as large as the screen and a second sky, and the sun, the shadows and the probes of the map would not fall on the hands.
##
## `muzzle()` and `eject()` say where the muzzle and the port *seem* to be in the world, for the camera's wider lens: flashes, tracers and cases start there.

## A case leaves the gun now: at once with every shot, for the Verdict when its bolt is pulled. It starts at `eject()`.
signal case_out(gun: int)
## The hand lets go of a spent magazine. Drawn at `at` in the world with this material it is where the hand just had it.
signal magazine_out(mesh: Mesh, material: Material, at: Transform3D, speed: Vector3)

const THROW := 0.55
const BLOW := 0.62
const MANTLE := 0.4
## Blue for team 0, red for team 1: the hair of light on the knuckles, and the light a blade leaves.
const SIDES: Array[Vector3] = [Vector3(0.16, 0.9, 2.6), Vector3(3.0, 0.35, 0.2)]
const TRAILS: Array = [[Vector3(0.03, 0.62, 1.5), Vector3(1.5, 4.2, 5.6)], [Vector3(1.7, 0.32, 0.03), Vector3(6.0, 2.6, 0.9)]]
static var _badged: ArrayMesh
## The crest of the side on the sleeves (tools/godot/badges.ts).
const BADGES: Array[Texture2D] = [preload("res://actors/hands/badge_vanguard.svg"), preload("res://actors/hands/badge_redline.svg")]
## The marks on the iron sights.
const MARK := Color("24ff52")
const SHADERS := "res://actors/hands/shaders/"

var view: MatchView
var rig: HandsRig
## What one sees of oneself in a slide.
var legs := HandsLegs.new()
var state := HandsState.new()
## The eye is behind the Verdict's scope: the hands are out of the picture, and the HUD draws the lens.
var scoped := false

var _lensed: Array[ShaderMaterial] = []
var _cloth: ShaderMaterial
var _trail: ShaderMaterial
var _screen: ShaderMaterial
var _lamp: ShaderMaterial
var _loose: Dictionary = {}
var _seat := -2
var _team := -1
var _up := false
var _dressed := -1
var _yaw := 0.0
var _pitch := 0.0
var _beat := 0.0
var _through := -1.0
var _shot_before := 9.0
var _reload_before := -1.0
var _half := 0.0

func _init() -> void:
	rig = HandsRig.new()
	add_child(rig)
	add_child(legs)
	_dress()
	lens(0.0)
	visible = false

func attach(to: MatchView) -> void:
	if view != null:
		view.happened.disconnect(_happened)
		view.began.disconnect(_anew)
	view = to
	view.happened.connect(_happened)
	view.began.connect(_anew)
	HandsLegs.prepare()
	_anew()

func _anew() -> void:
	_seat = -2
	_up = false
	_dressed = -1

## The cloth of the sleeves, the gloves and the straps.
func wear(sleeve: Color, glove: Color, strap: Color) -> void:
	_cloth.set_shader_parameter("sleeve", sleeve)
	_cloth.set_shader_parameter("glove", glove)
	_cloth.set_shader_parameter("strap", strap)

## Where the muzzle seems to be in the world.
func muzzle() -> Vector3:
	return seems(rig.hold.transform * (rig.gun.at.muzzle as Vector3)) if rig.gun != null else global_position

## Where a spent case leaves the gun, as it seems to be in the world.
func eject() -> Vector3:
	return seems(rig.hold.transform * (rig.gun.at.eject as Vector3)) if rig.gun != null else global_position

## Takes a place in front of the eye to where it seems to be in the world: the hands' lens is longer than the camera's.
func seems(p: Vector3) -> Vector3:
	return global_transform * _wider(p)

func _wider(p: Vector3) -> Vector3:
	var cam := get_parent() as Camera3D
	if cam == null or not cam.is_inside_tree():
		return p
	var k := 0.0
	if cam.keep_aspect == Camera3D.KEEP_HEIGHT:
		k = tan(deg_to_rad(cam.fov) / 2.0)
	else:
		var size := cam.get_viewport().get_visible_rect().size
		k = tan(deg_to_rad(cam.fov) / 2.0) * size.y / size.x
	return Vector3(p.x * k / _half, p.y * k / _half, p.z)

## The longer lens for what we hold, by how far the sights are up.
func lens(ads: float) -> void:
	_half = tan(deg_to_rad(lerpf(rig.data.lens[0], rig.data.lens[1], ads)) / 2.0)
	for m in _lensed:
		m.set_shader_parameter("lens", _half)

func _process(dt: float) -> void:
	if view == null:
		return
	var i := view.eyes
	var p: SlamPlayer = view.seats[i] if i >= 0 and i < view.seats.size() else null
	if p == null or p.alive == 0 or p.active == 0 or view.m.phase == 3:
		visible = false
		scoped = false
		_up = false
		return
	if i != _seat or not _up:
		if i != _seat:
			rig.anew()
		# At the start of a round the gun is made ready with a flourish.
		rig.begin(view.m.phase == 0 and i == view.me)
		_look(p)
		_through = -1.0
		_reload_before = -1.0
		state = HandsState.new()
		_shot_before = state.shot
		_seat = i
		_up = true
	if p.team != _team:
		_team = clampi(p.team, 0, 1)
		_cloth.set_shader_parameter("team", SIDES[_team])
		_cloth.set_shader_parameter("badge", BADGES[_team])
		_trail.set_shader_parameter("inner", TRAILS[_team][0])
		_trail.set_shader_parameter("edge", TRAILS[_team][1])
	_trousers(i, p)
	_read(dt, p)
	lens(p.ads)
	rig.update(dt, state)
	legs.pose(rig.sway.gait.slid, view.time, state.bob * clampf(state.speed / 9.0, 0.0, 1.0), _wider(Vector3(1, 0, -1)).x)
	scoped = p.gun_id() == SlamK.VERDICT and p.ads > 0.9
	visible = not scoped
	_drop(p)
	if rig.device.visible:
		_screen.set_shader_parameter("done", state.work)
		_screen.set_shader_parameter("cut", 1.0 if state.cut else 0.0)
		var on := 1.0 if fmod(view.time * (2.0 + state.work * 7.0), 1.0) < 0.5 else 0.08
		_lamp.set_shader_parameter("glow", (Vector3(0.2, 5.0, 1.6) if state.cut else Vector3(6.0, 0.4, 0.1)) * on)

## The same that the others see on whoever it is (Soldiers._make).
func _trousers(i: int, p: SlamPlayer) -> void:
	if _dressed == i * 2 + p.team:
		return
	_dressed = i * 2 + p.team
	var n := 0
	for j in i:
		if view.seats[j].active != 0 and view.seats[j].team == p.team:
			n += 1
	legs.wear(Soldier.OUTFITS[n % Soldier.OUTFITS.size()], Settings.value("look/ours", UiKit.OURS))

## Where we look, without the kick of the gun. The camera knows it better than the seat does: it turns with every picture and not with every step of the rules.
func _look(p: SlamPlayer) -> Vector2:
	var at := Vector2(p.yaw, p.pitch)
	var cam := get_parent() as Camera3D
	if cam != null and cam.is_inside_tree():
		var e := cam.global_basis.get_euler()
		at = Vector2(e.y - p.kick_y, e.x - p.kick_p)
	var turned := Vector2(wrapf(at.x - _yaw, -PI, PI), at.y - _pitch)
	_yaw = at.x
	_pitch = at.y
	return turned

static func _gone(left: float, whole: float) -> float:
	return clampf(1.0 - left / whole, 0.0, 1.0) if left > 0.0 else -1.0

## What the hands have to know, from the seat and the match.
func _read(dt: float, p: SlamPlayer) -> void:
	var s := state
	var g := p.gun()
	var turned := _look(p)
	s.turnX = turned.x
	s.turnY = turned.y
	s.gun = p.gun_id()
	s.ads = p.ads
	s.sprint = p.sprint
	s.speed = Vector2(p.vx, p.vz).length()
	s.ground = p.ground == 1
	s.slide = p.slide_t > 0.0
	s.work = p.work
	s.cut = view.m.attack != p.team
	s.reload = _gone(p.reload_t, g.reload)
	# The rounds count before the move is over: it goes on as it began.
	if _through < 0.0 or s.reload < _through:
		s.empty = p.ammo() == 0
	_through = s.reload
	s.melee = _gone(p.melee_t, BLOW)
	s.item = "stun" if p.tac_t > 0.0 else "frag"
	s.nade = _gone(p.tac_t, THROW) if p.tac_t > 0.0 else _gone(p.nade_t, THROW)
	s.cook = maxf(0.0, s.cook) + dt if p.cook > 0.0 and p.nade_t <= 0.0 else -1.0
	s.swap = _gone(p.swap_t, g.raise)
	s.shot += dt
	s.low = 1.0 if p.height < 1.5 else 0.0
	s.up = p.vy
	s.side = p.vx * cos(p.yaw) - p.vz * sin(p.yaw)
	s.ahead = -p.vx * sin(p.yaw) - p.vz * cos(p.yaw)
	s.mantle = _gone(p.mantle_t, MANTLE)
	s.stun = clampf(p.stun_t * 2.0, 0.0, 1.0)
	s.bob = float(Settings.value("video/bob", 1.0))
	# The stride belongs to the body, and the camera keeps it if it is the game's own.
	var feel: Variant = get_parent().get("feel") if get_parent() != null else null
	if feel is Object and "beat" in feel:
		_beat = feel.beat
	elif s.ground and not s.slide:
		_beat += dt * s.speed * 0.72 * PI
	s.beat = _beat

func _happened(e: SlamEvent) -> void:
	if view.eyes < 0 or _seat != view.eyes or not _up:
		return
	var mine := e.a == view.eyes
	var p := view.seats[view.eyes]
	match e.kind:
		SlamK.E_SHOT:
			if mine and rig.gun != null:
				state.shot = 0.0
				rig.sway.fired(rig.gun, p.ads, SlamGuns.gun(e.b))
		SlamK.E_JUMP:
			if mine:
				rig.sway.hop()
		SlamK.E_LAND:
			if mine:
				rig.sway.landed(e.v / 10.0)
		SlamK.E_SLIDE:
			if mine:
				rig.sway.slid(state.bob)
		SlamK.E_CANCEL:
			# The jump that finishes a cancel (2) is heard, and not felt again in the hands.
			if mine and e.v != 2:
				rig.sway.cancelled(state.bob)
		SlamK.E_SWAP:
			if mine:
				# A rifle put away before its bolt was worked comes back with the rest of that still to do.
				state.shot = p.gun().gap - p.fire_cd if p.fire_cd > 0.0 else 9.0
		SlamK.E_HIT:
			if e.b == view.eyes:
				var by: SlamPlayer = view.seats[e.a] if e.a < view.seats.size() else null
				var side := sin(atan2(p.x - by.x, p.z - by.z) - p.yaw) if by != null and by != p else 0.0
				rig.sway.struck(side, clampf(e.v / 60.0, 0.15, 0.8))

## What the gun has no more use for: cases, and the magazine the left hand lets go of. client/match/magazines.ts.
func _drop(p: SlamPlayer) -> void:
	var h := rig.gun
	if h == null or h.id != state.gun:
		return
	var late := h.pulled
	if not scoped and (_shot_before < late or state.shot < _shot_before) and state.shot >= late and state.shot < late + 0.25:
		case_out.emit(h.id)
	_shot_before = state.shot
	var r := state.reload
	var before := _reload_before
	_reload_before = r
	var mag: MeshInstance3D = h.parts.get("mag")
	if mag == null:
		return
	var gone: float = h.mag_times[2 if state.empty else 0]
	var home: float = h.mag_times[3 if state.empty else 1]
	var drop := gone + (home - gone) * 0.3
	var next := gone + (home - gone) * 0.55
	# The hand is empty from the moment it lets go until it is out of sight.
	mag.visible = not (r > drop and r < next)
	if before >= 0.0 and before < drop and r >= drop and r < next:
		var middle := mag.mesh.get_aabb().get_center()
		var at := rig.hold.transform * mag.transform
		var basis_ := global_basis * at.basis
		magazine_out.emit(mag.mesh, _loose[h.file], Transform3D(basis_, seems(at * middle) - basis_ * middle), global_basis * Vector3(-0.7, 0.3, -1.4) + Vector3(p.vx, p.vy, p.vz))

# ---- What everything is made of ----

static func _paint(shader: String, with: Dictionary) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = load(SHADERS + shader + ".gdshader")
	for k: String in with:
		m.set_shader_parameter(k, with[k])
	return m

func _own(shader: String, with: Dictionary) -> ShaderMaterial:
	var m := _paint(shader, with)
	_lensed.append(m)
	return m

static func _sheets(file: String) -> Dictionary:
	var at := "res://actors/hands/%s_%s.webp"
	return {"base": load(at % [file, "base"]), "nor": load(at % [file, "nor"]), "arm": load(at % [file, "arm"]), "fine": load("res://actors/hands/fine.webp")}

## Writes into each corner of the arms where it lies on the badge: across it, toward the hand, and out of the arm, in metres. The shader only ever sees the arms bent.
static func _with_badge(from: Mesh, to_badge: Transform3D) -> ArrayMesh:
	if _badged == null:
		_badged = ArrayMesh.new()
		for i in from.get_surface_count():
			var a := from.surface_get_arrays(i)
			var at: PackedFloat32Array = []
			for v: Vector3 in a[Mesh.ARRAY_VERTEX]:
				var b := to_badge * Vector3(absf(v.x), v.y, v.z)
				at.append_array([-b.x if v.x < 0.0 else b.x, b.y, b.z])
			a[Mesh.ARRAY_CUSTOM0] = at
			var wide := Mesh.ARRAY_FLAG_USE_8_BONE_WEIGHTS if (a[Mesh.ARRAY_BONES] as PackedInt32Array).size() == at.size() / 3 * 8 else 0
			_badged.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a, [], {}, (Mesh.ARRAY_CUSTOM_RGB_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT) | wide)
	return _badged

func _dress() -> void:
	var iron := _own("plain", {"color": Color("24282c"), "metal": 0.55, "rough": 0.52})
	var mark := MARK.srgb_to_linear() * 1.2
	var dots := _own("plain", {"color": Color.BLACK, "metal": 0.0, "rough": 0.6, "glow": Vector3(mark.r, mark.g, mark.b)})
	for id: int in rig.guns:
		var g: HandsGun = rig.guns[id]
		var skin := _own("gun", _sheets(g.file))
		# The same for a magazine that falls: an ordinary thing of the world.
		_loose[g.file] = _paint("gun", _sheets(g.file).merged({"lens": 0.0}))
		for part: String in g.parts:
			var m := skin
			if part == "glass":
				m = _own("glass", {})
			elif part == "ironDots":
				m = dots
			elif part.begins_with("iron"):
				m = iron
			(g.parts[part] as MeshInstance3D).material_override = m
	var at := "res://actors/hands/"
	_cloth = _own("arms", {"folds": load(at + "arms_map.webp"), "nor": load(at + "arms_nor.webp"), "weave": load(at + "weave_nor.png"), "pattern": load(at + "cloth_camo.webp")})
	for m: MeshInstance3D in rig.arms.skeleton.find_children("*", "MeshInstance3D", true, false):
		m.mesh = _with_badge(m.mesh, rig.arms.badge().affine_inverse())
	_put(rig.arms.skeleton, _cloth)
	_put(rig.blade.root, _own("gun", _sheets("knife")))
	_trail = _own("trail", {})
	rig.blade.trail.material_override = _trail
	for i: String in rig.items:
		_put(rig.items[i], _own("gun", _sheets(i)))
	# What burns on a frag: the groove near its foot.
	_named(rig.items.frag, "lamp", _own("plain", {"color": Color("220500"), "metal": 0.1, "rough": 0.6, "glow": Vector3(1.0, 0.16, 0.03) * 9.0}))
	_screen = _own("screen", {})
	_lamp = _own("plain", {"color": Color.BLACK, "metal": 0.0})
	_named(rig.device, "body", _own("plain", {"painted": true}))
	_named(rig.device, "screen", _screen)
	_named(rig.device, "lamp", _lamp)
	for o: MeshInstance3D in rig.find_children("*", "MeshInstance3D", true, false):
		# The body of the soldier throws the shadow. And what is drawn through another lens is not where the camera thinks: it is never left out.
		o.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		o.gi_mode = GeometryInstance3D.GI_MODE_DYNAMIC
		o.custom_aabb = AABB(Vector3.ONE * -2.0, Vector3.ONE * 4.0)
		o.lod_bias = 128.0

static func _put(under: Node, m: Material) -> void:
	for o: MeshInstance3D in under.find_children("*", "MeshInstance3D", true, false):
		o.material_override = m

static func _named(under: Node, part: String, m: Material) -> void:
	for o: MeshInstance3D in under.find_children(part, "MeshInstance3D", true, false):
		o.material_override = m
