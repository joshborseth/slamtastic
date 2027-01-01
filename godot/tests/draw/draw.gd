extends Node
## Draws everything in the project that can be drawn, one thing after the other, reads each picture back and saves it.
##   draw.tscn -- <folder for the pictures> [--share=1/4] [part of a path ...]
## Drawing on a processor is slow, so several can share the work: --share=2/4 draws every fourth thing, from the second on.
## Every .gdshader on something of its kind, every material on a ball and a board, every mesh, every scene (.tscn, .glb) as it is, and
## every menu (app/screens.gd); a scene with `attach(view)` gets a DemoView. Leaves with 1 if anything printed an error while it was drawn, would not load, or came out
## as one flat colour, which is what a player with a broken shader sees.
##
## What draws nothing by itself (a flash that waits for a shot) is only noted, in report.txt next to the pictures: nobody can tell from
## here whether that is right. tools/godot/check.sh and check.ps1 run this, here and on Windows.

const SIZE := Vector2i(640, 360)
## Not drawn one by one: what belongs to the tests and tools (gun_pics takes pictures for the menus), and the game itself, which takes the
## window over (check.ps1 starts that whole).
const SKIP: PackedStringArray = ["res://.godot/", "res://tests/", "res://tools/", "res://build/", "res://app/main.tscn", "res://ui/menu/gun_pics.tscn"]
## At least so many frames of each thing (four where they take long), and at most so many while pipelines are still being made for it.
const FRAMES := 8
const MOST := 90
## Nor longer than this, in ms: the whole map takes seconds for a frame on a processor. A pipeline refused later still counts, for the next thing.
const PATIENCE := 15000
## What we know is wrong and have not mended yet: part of the message, and what it is. It is reported as owed and does not fail the check.
## Take a line away as soon as it is mended, or it will hide the next one.
const OWED: Dictionary = {
	"Too many instances using shader instance variables": "OpenGL has room for 256 things with values of their own (light_patch, tint, own_red ...), and Foundry has more props: the rest gets wrong colours",
	"global_shader_uniforms.instance_buffer_pos.has(p_instance)": "follows from there being no room, see above",
}

## Hears every error the engine and the scripts print, from any thread.
class Ear extends Logger:
	var lock := Mutex.new()
	var heard: PackedStringArray = []

	func _log_error(function: String, file: String, line: int, code: String, rationale: String, _editor_notify: bool, error_type: int, _traces: Array[ScriptBacktrace]) -> void:
		if error_type == ERROR_TYPE_WARNING:
			return
		var kind: String = ["error", "warning", "script error", "shader error"][error_type]
		lock.lock()
		heard.append("%s: %s (%s:%d %s)" % [kind, rationale if rationale != "" else code, file, line, function])
		lock.unlock()

	func take() -> PackedStringArray:
		lock.lock()
		var h := heard
		heard = PackedStringArray()
		lock.unlock()
		return h

var ear := Ear.new()
var out := ""
var report: PackedStringArray = []
var bad := 0
var drawn := 0
var owing := 0
var stage: Node
## What the empty stage looks like, by kind of stage.
var empties: Dictionary[String, Image] = {}
var thumbs: Array[Image] = []
var titles: PackedStringArray = []

func _ready() -> void:
	var args := OS.get_cmdline_user_args()
	out = args[0] if args.size() > 0 else OS.get_user_data_dir().path_join("draw")
	var only: Array[String] = []
	var share := PackedStringArray(["1", "1"])
	for a in args.slice(1):
		if a.begins_with("--share="):
			share = a.trim_prefix("--share=").split("/")
		else:
			only.append(a)
	DirAccess.make_dir_recursive_absolute(out)
	OS.add_logger(ear)
	# A scene that wants to change the scene must not throw this one away.
	get_tree().set_deferred("current_scene", null)
	get_window().size = SIZE
	get_window().mode = Window.MODE_WINDOWED
	var info := Engine.get_version_info()
	say("Godot %s, %s, %s" % [info.string, RenderingServer.get_current_rendering_method(), RenderingServer.get_current_rendering_driver_name()])
	say("drawn by %s (%s), %s" % [RenderingServer.get_video_adapter_name(), RenderingServer.get_video_adapter_vendor(), RenderingServer.get_video_adapter_api_version()])
	for i in 5:
		await get_tree().process_frame
	if DisplayServer.get_name() == "headless":
		say("FAIL  there is no screen: run without --headless")
		_leave(1)
		return
	if not await _sound():
		_leave(1)
		return
	var files: Array[String] = []
	_find("res://", files)
	files.sort()
	# The menus are made by scripts, so they are no files. app/screens.gd can open each of them.
	for name in MenuScreens.ALL:
		files.append("screen:" + name)
	files = files.filter(func(f: String) -> bool: return only.is_empty() or only.any(func(o: String) -> bool: return f.contains(o)))
	for i in files.size():
		if i % int(share[1]) == int(share[0]) - 1:
			await _one(files[i])
	await _sheets()
	say("%d things drawn, %d failed, %d with something we know and have not mended" % [drawn, bad, owing])
	_leave(1 if bad > 0 else 0)

func say(line: String) -> void:
	print(line)
	report.append(line)
	# As we go: if the next thing takes the process down, this says which one it was.
	var f := FileAccess.open(out.path_join("report.txt"), FileAccess.WRITE)
	if f != null:
		f.store_string("\n".join(report) + "\n")

func _leave(code: int) -> void:
	OS.remove_logger(ear)
	# The last line, and check.sh looks for it: a scene that quits by itself would otherwise pass for a clean end.
	print("draw: finished with %d" % code)
	get_tree().quit(code)

## The check of the check: a stage must have colours, an empty window none, and a shader that is wrong must be heard.
func _sound() -> bool:
	var fine := true
	_clear("2d")
	(stage.get_child(0) as ColorRect).material = null
	if not flat(await _picture()):
		say("FAIL  an empty window is not seen as one colour")
		fine = false
	for kind: String in ["3d", "2d"]:
		_clear(kind)
		empties[kind] = await _picture()
		empties[kind].save_png(out.path_join("_stage_%s.png" % kind))
		if flat(empties[kind]):
			say("FAIL  the bare %s stage comes out as one colour: nothing can be drawn here" % kind)
			fine = false
	var said := ear.take()
	for line in said:
		say("FAIL  the bare stage: " + line)
		fine = false
	print("(one shader error follows, on purpose)")
	var wrong := Shader.new()
	wrong.code = "shader_type spatial; void fragment() { ALBEDO = nothing_of_this_name; }"
	_clear("3d")
	_show_material(_material(wrong))
	await _picture()
	if ear.take().is_empty():
		say("FAIL  a broken shader went unnoticed")
		fine = false
	return fine

func _find(dir: String, files: Array[String]) -> void:
	# ResourceLoader, not DirAccess: in an exported game the files have other names.
	for f in ResourceLoader.list_directory(dir):
		var path := dir.path_join(f)
		if Array(SKIP).any(func(s: String) -> bool: return path.begins_with(s)):
			continue
		if f.ends_with("/"):
			_find(path, files)
		elif f.get_extension() in ["gdshader", "tres", "res", "material", "tscn", "scn", "glb", "gltf", "obj"]:
			files.append(path)

func _one(path: String) -> void:
	print("      %s" % path)
	var began := Time.get_ticks_msec()
	ear.take()
	var wrong: PackedStringArray = []
	var screen := path.begins_with("screen:")
	var res: Resource = null if screen else load(path)
	var kind := "3d"
	var seen := true
	if screen:
		kind = "2d"
		_clear("")
		await MenuScreens.open(stage, path.trim_prefix("screen:"))
	elif res == null:
		wrong.append("does not load")
		seen = false
	elif res is Shader:
		kind = "2d" if (res as Shader).get_mode() == Shader.MODE_CANVAS_ITEM else "3d"
		_clear(kind)
		_show_material(_material(res))
	elif res is Material:
		kind = "2d" if res is CanvasItemMaterial or (res is ShaderMaterial and res.shader != null and res.shader.get_mode() == Shader.MODE_CANVAS_ITEM) else "3d"
		_clear(kind)
		_show_material(res)
	elif res is Mesh:
		_clear(kind)
		var inst := MeshInstance3D.new()
		inst.mesh = res
		stage.add_child(inst)
		_frame()
	elif res is Environment:
		_clear(kind)
		(stage.get_node("World") as WorldEnvironment).environment = res
	elif res is PackedScene:
		kind = _show_scene(res)
	else:
		# A theme, a curve, a table: loading it was all there is.
		seen = false
	if seen:
		var img := await _picture()
		drawn += 1
		if img == null:
			wrong.append("no picture")
		else:
			var name := path.trim_prefix("res://").replace("/", "_").replace(":", "_") + ".png"
			img.save_png(out.path_join(name))
			# A second look a little later: what moves cannot be held against another machine's picture as strictly as what stands still.
			for i in 2:
				await get_tree().process_frame
			await RenderingServer.frame_post_draw
			# A demo plays by the clock on the wall, and a shader may too, whether or not they happen to stand still just now.
			if path.ends_with("demo.tscn") or _has_clock() or apart(img, get_viewport().get_texture().get_image()) > 0.01:
				say("moves %s" % name)
			if flat(img):
				wrong.append("the picture is one colour")
			titles.append(path.trim_prefix("res://"))
			img.resize(320, 180, Image.INTERPOLATE_BILINEAR)
			thumbs.append(img)
			if empties.has(kind) and same(img, empties[kind]):
				say("note  %s draws nothing by itself" % path)
	var owed: Dictionary[String, int] = {}
	for line in ear.take():
		var known := ""
		for o: String in OWED:
			if line.contains(o):
				known = o
		if known == "":
			wrong.append(line)
		else:
			owed[known] = owed.get(known, 0) + 1
	for o in owed:
		say("OWED  %s, %d times: %s" % [path, owed[o], OWED[o]])
		owing += 1
	_clear("")
	var took := Time.get_ticks_msec() - began
	if wrong.is_empty():
		say("ok    %s (%d ms)" % [path, took])
		return
	bad += 1
	say("FAIL  %s (%d ms)" % [path, took])
	for line in wrong.slice(0, 8):
		say("        " + line)
	if wrong.size() > 8:
		say("        ... and %d more" % (wrong.size() - 8))

## Waits until the picture is worth reading: some frames, and no pipeline made for a while. Pipelines are made in the background, and one
## that the driver refuses says so only then.
func _picture() -> Image:
	var began := Time.get_ticks_msec()
	var still := 0
	var made := -1
	for i in MOST:
		await get_tree().process_frame
		var now := 0
		for what in [RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_CANVAS, RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_MESH,
				RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_SURFACE, RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_DRAW,
				RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_SPECIALIZATION]:
			now += RenderingServer.get_rendering_info(what)
		still = still + 1 if now == made else 0
		made = now
		if i + 1 >= FRAMES and still >= 4 or i + 1 >= 4 and Time.get_ticks_msec() - began > PATIENCE:
			break
	await RenderingServer.frame_post_draw
	var tex := get_viewport().get_texture()
	return tex.get_image() if tex != null else null

## Whether the whole picture is one colour, give or take what rounding does.
static func flat(img: Image) -> bool:
	var lo := Color(1, 1, 1)
	var hi := Color(0, 0, 0)
	for y in range(0, img.get_height(), 5):
		for x in range(0, img.get_width(), 5):
			var c := img.get_pixel(x, y)
			lo = Color(minf(lo.r, c.r), minf(lo.g, c.g), minf(lo.b, c.b))
			hi = Color(maxf(hi.r, c.r), maxf(hi.g, c.g), maxf(hi.b, c.b))
	return maxf(hi.r - lo.r, maxf(hi.g - lo.g, hi.b - lo.b)) < 0.02

## How far two pictures of one size are from each other: the worst of 16 by 9 fields, 0 to 1. check_same.py measures the same way.
static func apart(a: Image, b: Image) -> float:
	var most := 0.0
	var one := a.duplicate() as Image
	one.resize(16, 9, Image.INTERPOLATE_TRILINEAR)
	b.resize(16, 9, Image.INTERPOLATE_TRILINEAR)
	for y in 9:
		for x in 16:
			var c := one.get_pixel(x, y)
			var d := b.get_pixel(x, y)
			most = maxf(most, maxf(absf(c.r - d.r), maxf(absf(c.g - d.g), absf(c.b - d.b))))
	return most

static func same(small: Image, whole: Image) -> bool:
	var other := whole.duplicate() as Image
	other.resize(small.get_width(), small.get_height(), Image.INTERPOLATE_BILINEAR)
	for y in range(0, small.get_height(), 2):
		for x in range(0, small.get_width(), 2):
			var a := small.get_pixel(x, y)
			var b := other.get_pixel(x, y)
			if absf(a.r - b.r) + absf(a.g - b.g) + absf(a.b - b.b) > 0.04:
				return false
	return true

## Takes the last thing away and sets up an empty stage: "3d" a floor under a sky with a sun and a camera, "2d" a board of two colours.
func _clear(kind: String) -> void:
	# The menus hold on to what they stand on, and a demo may have begun a match.
	App.stop()
	Net.leave()
	if stage != null:
		stage.queue_free()
		remove_child(stage)
	# Whatever a scene put in place of the running one.
	var now := get_tree().current_scene
	if now != null and now != self:
		now.queue_free()
		get_tree().current_scene = null
	get_tree().paused = false
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	stage = Node.new() if kind != "3d" else Node3D.new()
	add_child(stage)
	if kind == "2d":
		var back := ColorRect.new()
		back.set_anchors_preset(Control.PRESET_FULL_RECT)
		var s := Shader.new()
		s.code = "shader_type canvas_item; void fragment() { float odd = mod(floor(UV.x * 16.0) + floor(UV.y * 9.0), 2.0); COLOR = vec4(mix(vec3(0.16, 0.18, 0.22), vec3(0.34, 0.38, 0.44), odd), 1.0); }"
		back.material = _material(s)
		stage.add_child(back)
	elif kind == "3d":
		var env := Environment.new()
		env.background_mode = Environment.BG_SKY
		env.sky = Sky.new()
		env.sky.sky_material = ProceduralSkyMaterial.new()
		env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
		var world := WorldEnvironment.new()
		world.name = "World"
		world.environment = env
		stage.add_child(world)
		var sun := DirectionalLight3D.new()
		sun.name = "Sun"
		sun.rotation_degrees = Vector3(-50, 35, 0)
		sun.shadow_enabled = true
		stage.add_child(sun)
		var eye := Camera3D.new()
		eye.name = "Eye"
		stage.add_child(eye)
		eye.look_at_from_position(Vector3(0, 1.6, 4.2), Vector3(0, 0.9, 0))
		eye.current = true
		var floor_ := MeshInstance3D.new()
		floor_.name = "Floor"
		floor_.mesh = PlaneMesh.new()
		(floor_.mesh as PlaneMesh).size = Vector2(12, 12)
		stage.add_child(floor_)

## Whether anything on the stage is drawn by a shader that looks at the clock.
func _has_clock() -> bool:
	for n: Node in stage.find_children("*", "", true, false):
		var all: Array = []
		if n is CanvasItem or n is FogVolume:
			all.append(n.material)
		elif n is WorldEnvironment and n.environment != null and n.environment.sky != null:
			all.append(n.environment.sky.sky_material)
		elif n is GPUParticles3D:
			return true
		if n is GeometryInstance3D:
			all.append_array([n.material_override, n.material_overlay])
			var mesh: Mesh = n.mesh if n is MeshInstance3D else n.multimesh.mesh if n is MultiMeshInstance3D and n.multimesh != null else null
			for i in mesh.get_surface_count() if mesh != null else 0:
				all.append(mesh.surface_get_material(i))
				if n is MeshInstance3D:
					all.append(n.get_surface_override_material(i))
		for m: Material in all:
			while m != null:
				if m is ShaderMaterial and m.shader != null and _ticks(m.shader.code, m.shader.resource_path.get_base_dir()):
					return true
				m = m.next_pass
	return false

static func _ticks(code: String, folder: String) -> bool:
	if code.contains("TIME"):
		return true
	for found in RegEx.create_from_string("#include \"([^\"]+)\"").search_all(code):
		var path := found.get_string(1)
		if not path.begins_with("res://"):
			path = folder.path_join(path).simplify_path()
		var part := load(path) as ShaderInclude
		if part != null and _ticks(part.code, path.get_base_dir()):
			return true
	return false

static func _material(s: Shader) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = s
	return m

func _show_material(m: Material) -> void:
	var mode := (m as ShaderMaterial).shader.get_mode() if m is ShaderMaterial and m.shader != null else -1
	if m is CanvasItemMaterial or mode == Shader.MODE_CANVAS_ITEM:
		var board := ColorRect.new()
		board.material = m
		board.position = Vector2(320, 180)
		board.size = Vector2(1280, 720)
		stage.add_child(board)
	elif m is ProceduralSkyMaterial or m is PanoramaSkyMaterial or m is PhysicalSkyMaterial or mode == Shader.MODE_SKY:
		var env := (stage.get_node("World") as WorldEnvironment).environment
		env.sky.sky_material = m
	elif m is FogMaterial or mode == Shader.MODE_FOG:
		(stage.get_node("World") as WorldEnvironment).environment.volumetric_fog_enabled = true
		var fog := FogVolume.new()
		fog.size = Vector3(4, 2, 4)
		fog.material = m
		stage.add_child(fog)
	elif m is ParticleProcessMaterial or mode == Shader.MODE_PARTICLES:
		var parts := GPUParticles3D.new()
		parts.process_material = m
		parts.draw_pass_1 = BoxMesh.new()
		(parts.draw_pass_1 as BoxMesh).size = Vector3.ONE * 0.1
		parts.preprocess = 0.5
		parts.position.y = 1.0
		stage.add_child(parts)
	else:
		var ball := SphereMesh.new()
		ball.radius = 0.7
		ball.height = 1.4
		var board := QuadMesh.new()
		board.size = Vector2(1.5, 1.5)
		for i in 2:
			var inst := MeshInstance3D.new()
			inst.mesh = [ball, board][i]
			inst.material_override = m
			inst.position = Vector3(-0.9 + 1.8 * i, 0.9, 0)
			stage.add_child(inst)

func _show_scene(packed: PackedScene) -> String:
	var node := packed.instantiate()
	var kind := "3d" if node is Node3D or not node.find_children("*", "Node3D", true, false).is_empty() else "2d"
	_clear(kind)
	stage.add_child(node)
	# Only now: many scenes build themselves as they come in, and two floors at one height or two suns would be a picture of nothing.
	if kind == "3d":
		if node is WorldEnvironment or not node.find_children("*", "WorldEnvironment", true, false).is_empty():
			stage.get_node("World").free()
			stage.get_node("Floor").free()
		if not node.find_children("*", "DirectionalLight3D", true, false).is_empty():
			stage.get_node("Sun").free()
	if node.has_method("attach"):
		node.call("attach", DemoView.make())
	if kind == "3d":
		var eyes: Array[Node] = node.find_children("*", "Camera3D", true, false)
		if node is Camera3D:
			eyes.append(node)
		if eyes.is_empty():
			_frame()
		elif get_viewport().get_camera_3d() == stage.get_node("Eye"):
			(eyes[0] as Camera3D).make_current()
	return kind

## Puts the camera where all that has been added fits into the picture.
func _frame() -> void:
	var box := AABB()
	var any := false
	for n: Node in stage.find_children("*", "VisualInstance3D", true, false):
		if n.name == "Floor" or n is Light3D or n is Decal or n is ReflectionProbe or n is FogVolume or n is VoxelGI or n is LightmapGI:
			continue
		var v := n as VisualInstance3D
		var b := v.global_transform * v.get_aabb()
		if not b.is_finite() or b.get_longest_axis_size() > 2000.0:
			continue
		box = box.merge(b) if any else b
		any = true
	if not any:
		return
	if stage.has_node("Floor"):
		(stage.get_node("Floor") as Node3D).position.y = minf(box.position.y, 0.0)
	var eye := stage.get_node("Eye") as Camera3D
	var far := maxf(box.size.length() * 0.75, 0.3)
	eye.near = clampf(far * 0.01, 0.005, 0.1)
	eye.look_at_from_position(box.get_center() + Vector3(0.55, 0.4, 0.75).normalized() * far, box.get_center())

## All the pictures together, with names, so that a person can look at them at once: sheet_0.png and so on.
func _sheets() -> void:
	var on_one := 30
	for page in ceili(float(thumbs.size()) / on_one):
		_clear("")
		var grid := GridContainer.new()
		grid.columns = 6
		grid.add_theme_constant_override("h_separation", 4)
		grid.add_theme_constant_override("v_separation", 2)
		stage.add_child(grid)
		for i in range(page * on_one, mini(thumbs.size(), (page + 1) * on_one)):
			var cell := VBoxContainer.new()
			var pic := TextureRect.new()
			pic.texture = ImageTexture.create_from_image(thumbs[i])
			cell.add_child(pic)
			var title := Label.new()
			title.text = titles[i]
			title.add_theme_font_size_override("font_size", 16)
			title.clip_text = true
			title.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
			cell.add_child(title)
			grid.add_child(cell)
		get_window().size = Vector2i(1920, 1080)
		(await _picture()).save_png(out.path_join("sheet_%d.png" % page))
	get_window().size = SIZE
