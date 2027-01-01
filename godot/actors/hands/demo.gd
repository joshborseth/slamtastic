extends Node3D
## Looks at the hands alone, in every state there is, driven the way a match drives them: through a MatchView that nobody plays.
##
## One picture:    godot/tools/shot.sh res://actors/hands/demo.tscn /path/out.png 2 1280 720 gun=1 state=sights
## Many on a page: godot/tools/shot.sh res://actors/hands/demo.tscn /path/out.png 2 1280 720 gun=0,1,2,4 state=hip,half,sights cols=3
##   `state=all` are all of them. `at=0.3` is another moment of the state, in seconds, `at=0.1,0.2,0.3` several. `cross=1` marks the middle of the picture, `zoom=4` cuts
##   the middle out, `place=foundry` stands in the map, with `props=0` in the bare one, which is a lot faster on the processor.
## With a window:  godot --path godot res://actors/hands/demo.tscn      left and right go through the states, up and down through the guns.

const GUNS: PackedInt32Array = [SlamK.RIPSAW, SlamK.HORNET, SlamK.VERDICT, SlamK.SIDEKICK]
## Every state, and the moment of it that says most, in seconds.
const STATES: Dictionary = {
	"hip": 0.5, "walk": 0.6, "half": 0.12, "sights": 0.5, "fire": 0.33, "aimfire": 0.73, "bolt": 0.55, "reload": 0.75, "empty": 1.0, "emptybolt": 1.5, "sprint": 0.5, "slide": 0.3, "slidesights": 0.4,
	"swap": 0.35, "raise": 0.6, "frag": 0.4, "throw": 0.75, "stun": 0.05, "blow": 0.13, "jump": 0.3, "mantle": 0.18, "plant": 2.0, "defuse": 2.0, "hurt": 0.08, "dazed": 0.5,
}
const STEP := 1.0 / 60.0

var view: MatchView
var _hands: Hands
var _cam: Camera3D
var _gun := 0
var _state := "hip"
var _t := 0.0
var _live := true
var _done := false
var _p: SlamPlayer
var _told: Dictionary = {}
var _sheet: Image
var _label := Label.new()

func shot_ready() -> bool:
	return _done

func _ready() -> void:
	view = DemoView.make()
	_p = view.mine()
	_cam = $Camera
	_hands = preload("res://actors/hands/hands.tscn").instantiate()
	_cam.add_child(_hands)
	# The processor's renderer (Mesa's llvmpipe) gives back "not a number" here and there when it filters a picture at a slant, and that is a black speck on a gun.
	if "llvmpipe" in RenderingServer.get_video_adapter_name():
		get_viewport().anisotropic_filtering_level = Viewport.ANISOTROPY_DISABLED
	_cam.make_current()
	_hands.attach(view)
	add_child(_label)
	var o := {}
	for a in OS.get_cmdline_user_args():
		if "=" in a:
			o[a.get_slice("=", 0)] = a.get_slice("=", 1)
	if not o.has("state") and not o.has("gun"):
		_begin(GUNS[0], "hip")
		_done = true
		return
	_live = false
	_hands.set_process(false)
	_many(o)

func _many(o: Dictionary) -> void:
	if o.get("place", "") == "foundry":
		$Yard.free()
		var place: Node = (load("res://maps/foundry/foundry.tscn") as PackedScene).instantiate()
		if o.get("props", "1") == "0":
			var none := Node3D.new()
			none.name = "Props"
			place.add_child(none)
		add_child(place)
		_cam.position = Vector3(-11.5, 1.69, 6.8)
		_cam.rotation.y = -1.25
		# The mirrors of a place are drawn over the first frames.
		for i in 16:
			await get_tree().process_frame
	var guns: PackedStringArray = str(o.get("gun", "0")).split(",")
	var states: PackedStringArray = PackedStringArray(STATES.keys()) if o.get("state", "hip") == "all" else str(o.get("state", "hip")).split(",")
	var moments: PackedStringArray = str(o.get("at", "-1")).split(",")
	var n := guns.size() * states.size() * moments.size()
	var cols := int(o.get("cols", ceili(sqrt(n))))
	var size := get_window().size
	var cell := Vector2i(size.x / cols, size.y / cols)
	var zoom := float(o.get("zoom", 1.0))
	_sheet = Image.create(size.x if n > 1 else size.x, cell.y * ceili(float(n) / cols), false, Image.FORMAT_RGB8)
	$Cross.visible = o.has("cross")
	_label.visible = n > 1
	_label.add_theme_font_size_override("font_size", 20 * cols)
	_label.add_theme_constant_override("outline_size", 8 * cols)
	_label.add_theme_color_override("font_outline_color", Color.BLACK)
	var i := 0
	for g in guns:
		for s in states:
			_begin(int(g), s)
			for m in moments:
				var until: float = STATES[s] if m == "-1" else float(m)
				while _t < until - 1e-6:
					_step(STEP)
				_label.text = "%s %s %.2f" % [_hands.rig.gun.file if _hands.rig.gun != null else "", s, _t]
				await get_tree().process_frame
				await RenderingServer.frame_post_draw
				var img := get_viewport().get_texture().get_image()
				img.convert(Image.FORMAT_RGB8)
				if zoom != 1.0:
					var cut := Vector2i(Vector2(img.get_size()) / zoom)
					img = img.get_region(Rect2i((img.get_size() - cut) / 2, cut))
				img.resize(cell.x, cell.y, Image.INTERPOLATE_NEAREST if zoom > 1.0 else Image.INTERPOLATE_LANCZOS)
				_sheet.blit_rect(img, Rect2i(Vector2i.ZERO, cell), Vector2i(i % cols * cell.x, i / cols * cell.y))
				i += 1
	# The page takes the place of the picture, for whoever saves that.
	var page := TextureRect.new()
	page.texture = ImageTexture.create_from_image(_sheet)
	page.set_anchors_preset(Control.PRESET_FULL_RECT)
	page.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	page.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT
	var layer := CanvasLayer.new()
	add_child(layer)
	layer.add_child(page)
	if _sheet.get_height() > size.y or zoom != 1.0:
		# Longer than a screen: kept beside the picture of it.
		var args := OS.get_cmdline_user_args()
		_sheet.save_png(args[1].get_basename() + "_page.png")
	_done = true

func _begin(gun: int, state: String) -> void:
	_gun = gun
	_state = state
	_t = 0.0
	_told = {}
	_rest()
	view.m.phase = 0 if state == "raise" else 1
	_hands._anew()
	if state != "raise":
		# So that the gun is up and everything at rest before it begins.
		for i in 90:
			_hands._process(STEP)
			_hands.state.shot = 9.0

## Somebody who stands there and does nothing.
func _rest() -> void:
	_p.copy_from(DemoView.make().mine())
	_p.main = _gun if _gun != SlamK.SIDEKICK else SlamK.RIPSAW
	_p.slot = 1 if _gun == SlamK.SIDEKICK else 0
	_p.ammo_a = 20 if _p.main != SlamK.VERDICT else 4
	_p.ammo_b = 8

func _tell(kind: int, key: String, a := 0, b := 0, v := 0) -> void:
	if _told.has(key):
		return
	_told[key] = true
	view.tell(SlamK.at(kind, a, b, v, 0.0, 0.0, 0.0))

func _shoot(since: float) -> void:
	var gap := _p.gun().gap
	_tell(SlamK.E_SHOT, "shot%d" % floori(since / gap), 0, _p.gun_id())

func _step(dt: float) -> void:
	_t += dt
	view.time += dt
	_pose(_t)
	var g := _p.gun()
	var zoom := lerpf(1.0, g.zoom, smoothstep(0.0, 1.0, _p.ads))
	_cam.fov = rad_to_deg(2.0 * atan(tan(deg_to_rad(50.0)) / (16.0 / 9.0) / zoom))
	_hands._process(dt)

## The seat as the rules would have it, `t` seconds into the state.
func _pose(t: float) -> void:
	var p := _p
	var g := p.gun()
	var run := func(speed: float) -> void:
		p.vx = -sin(p.yaw) * speed
		p.vz = -cos(p.yaw) * speed
	match _state:
		"walk":
			run.call(5.0)
		"half":
			p.ads = 0.5
		"sights":
			p.ads = minf(1.0, t / g.ads)
		"fire":
			_shoot(t)
		"aimfire":
			p.ads = minf(1.0, t / 0.2)
			if t > 0.4:
				_shoot(t - 0.4)
		"bolt":
			_tell(SlamK.E_SHOT, "shot", 0, p.gun_id())
		"reload", "empty", "emptybolt":
			if _state != "reload" and t < 0.05:
				p.set_ammo(0)
			p.reload_t = maxf(0.0, g.reload * (1.0 - t / (1.9 if _gun != SlamK.VERDICT else g.reload)))
		"sprint":
			p.sprint = minf(1.0, t / 0.12)
			run.call(7.3)
		"slide", "slidesights":
			_tell(SlamK.E_SLIDE, "slide")
			p.slide_t = maxf(0.0, SlamK.SLIDE - t)
			p.height = 1.1
			run.call(8.0)
			if _state == "slidesights":
				p.ads = minf(1.0, t / g.ads)
		"swap":
			if t < 0.05:
				p.slot = 1 - (1 if _gun == SlamK.SIDEKICK else 0)
			elif p.swap_t <= 0.0 and not _told.has("swap"):
				p.slot = 1 if _gun == SlamK.SIDEKICK else 0
				_tell(SlamK.E_SWAP, "swap")
			if _told.has("swap"):
				p.swap_t = maxf(0.0, p.gun().raise - (t - 0.05))
		"frag":
			p.cook = maxf(0.01, SlamK.FUSE - t)
		"throw":
			p.cook = maxf(0.01, SlamK.FUSE - t) if t < 0.5 else 0.0
			p.nade_t = maxf(0.0, SlamK.THROW - (t - 0.5)) if t >= 0.5 else 0.0
		"stun":
			p.tac_t = maxf(0.0, SlamK.THROW - t)
		"blow":
			_tell(SlamK.E_MELEE, "blow")
			p.melee_t = maxf(0.0, 0.62 - t)
		"jump":
			if t < 0.5:
				_tell(SlamK.E_JUMP, "jump")
				p.ground = 0
				p.vy = 5.0 - t * 20.0
			else:
				_tell(SlamK.E_LAND, "land", 0, 0, 60)
				p.ground = 1
				p.vy = 0.0
		"mantle":
			p.mantle_t = maxf(0.0, 0.4 - t)
		"plant", "defuse":
			p.work = minf(0.99, t / 5.0)
			view.m.attack = p.team if _state == "plant" else 1 - p.team
		"hurt":
			_tell(SlamK.E_HIT, "hit", 1, 0, 50)
		"dazed":
			p.stun_t = maxf(0.0, 1.5 - t)

func _process(dt: float) -> void:
	if not _live:
		return
	_hands.set_process(false)
	_step(minf(dt, 0.05))
	if _t > 2.6:
		_begin(_gun, _state)
	_label.text = "%s %s %.1f" % [_hands.rig.gun.file if _hands.rig.gun != null else "", _state, _t]

func _unhandled_key_input(e: InputEvent) -> void:
	if not e.is_pressed() or not _live:
		return
	var names := STATES.keys()
	var at := names.find(_state)
	var g := GUNS.find(_gun)
	if e.is_action(&"ui_right"):
		at += 1
	elif e.is_action(&"ui_left"):
		at -= 1
	elif e.is_action(&"ui_down"):
		g += 1
	elif e.is_action(&"ui_up"):
		g -= 1
	else:
		return
	_begin(GUNS[posmod(g, GUNS.size())], names[posmod(at, names.size())])
