class_name MatchWarm
extends CanvasLayer
## Draws everything a match can show once, behind the loading screen, so that nothing stops the picture when it is seen for the first time in a fight.
##
## What Godot does by itself (4.4 and later): it makes a pipeline ready for every surface as soon as its node is in the tree, seen or not. What it does not do:
##   * the card's driver puts off a part of the work, and the pictures of a thing may not be on the card, until somebody draws with them. So for a few frames nothing is
##     left out of the picture, wherever it stands and whether or not its node is visible: the guns in the bag, frags, the bomb, all of the map.
##   * nothing is made ready for what is flat, the HUD. So every way of drawing it uses is used here once, its sheets and the table of scores are shown, and all the shapes
##     and letters it can need are made (Hud.prepare).
##   * lamps and marks on walls are switched on for the first time by the first shot. So all of them burn here, before the eye.
##   * the sounds are read off to the side from the moment the match is set up (audio/bank.gd), and whoever fires before theirs is there waits for the disk: thirty to seventy
##     milliseconds for each, all through the first seconds. So the loading screen waits until they are read.
##   * the mirror of a hall is drawn over several pictures, and until it is there steel shows magenta. That is so in every match, for the map is a new one each time.
##   * nobody has somebody in every outfit and with every gun around. So four stand there.
## No node is told to be visible, only the renderer: whoever owns a node would take it back in the same frame, or be confused.

## Enough for what is asked for in one frame to be drawn in the next, on a card that is two frames behind.
const FRAMES: int = 3
## Pipelines are still being made on other threads when the last thing was drawn. So long we wait for them at most, in seconds.
const MOST: float = 4.0
## As long nothing new was made, and it is over.
const CALM: int = 5
## So many pictures of the map alone come first: six sides of a mirror and what is made of them take eight, and steel looks right after sixteen.
## What is shown below must not be in it, so this has to be over before.
const MIRROR: int = 16
## Nobody draws a window that is not to be seen. Then we wait no longer than this, in seconds.
const UNSEEN: float = 2.0
## For the sounds we wait as long at most: a slow disk may not keep anybody out of a match.
const READ: float = 20.0

## The maps it was done for. What is ready stays ready until the game ends.
static var _done: Dictionary[String, bool] = {}
## Also without a screen: for tests.
static var always: bool = false

var _forced: Array[GeometryInstance3D] = []
## Lamps and marks that wait for somebody to shoot, where they were.
var _idle: Dictionary[Node3D, Vector3] = {}

## Does it for the scene of this match, and comes back when it is over.
static func run(game: ClientGame, map: String) -> void:
	if DisplayServer.get_name() == "headless" and not always:
		return
	await mirror(game.get_tree())
	if _done.has(map) or not is_instance_valid(game):
		return
	_done[map] = true
	var w := MatchWarm.new()
	# Under the loading screen, and over the HUD.
	w.layer = 11
	game.add_child(w)
	await w._all(game)
	if is_instance_valid(w):
		w.queue_free()

## Comes back when `MIRROR` pictures have been drawn.
static func mirror(tree: SceneTree) -> void:
	var to := Engine.get_frames_drawn() + MIRROR
	var was := -1
	var till := 0
	while Engine.get_frames_drawn() < to:
		if Engine.get_frames_drawn() != was:
			was = Engine.get_frames_drawn()
			till = Time.get_ticks_msec() + int(UNSEEN * 1000.0)
		elif Time.get_ticks_msec() > till:
			return
		await tree.process_frame

func _all(game: ClientGame) -> void:
	var tree := get_tree()
	var people := _people()
	game.add_child(people)
	var every := Every.new()
	every.size = Vector2(200, 200)
	add_child(every)
	if game.hud != null:
		game.hud.set("force_board", true)
	for n in game.find_children("*", "GeometryInstance3D", true, false):
		_forced.append(n)
		_show(n, true)
	if game.hud != null:
		game.hud.set("warming", true)
	# The card hears of lamps and marks only when the eye sees them.
	if game.eyes != null:
		var at := game.eyes.global_transform * Vector3(0.0, 0.0, -3.0)
		for n: Node3D in game.find_children("*", "OmniLight3D", true, false) + game.find_children("*", "Decal", true, false):
			if not n.visible:
				_idle[n] = n.global_position
				n.global_position = at
				n.visible = true
	for i in FRAMES:
		# Whoever hides a thing in its own frame hides it again: so it is said in each of them, after everybody else.
		for n in _forced:
			if is_instance_valid(n) and n.is_inside_tree():
				_show(n, true)
		every.queue_redraw()
		await tree.process_frame
	if game.hud != null and game.hud.has_method("prepare"):
		game.hud.call("prepare")
	var calm := 0
	var made := _made()
	var till := Time.get_ticks_msec() + int(MOST * 1000.0)
	while calm < CALM and Time.get_ticks_msec() < till:
		await tree.process_frame
		var now := _made()
		calm = calm + 1 if now == made else 0
		made = now
	till = Time.get_ticks_msec() + int(READ * 1000.0)
	while not Sfx.bank.warmed() and Time.get_ticks_msec() < till:
		await tree.process_frame
	for n in _forced:
		if is_instance_valid(n):
			_show(n, false)
	for n: Node3D in _idle:
		if is_instance_valid(n):
			n.visible = false
			n.global_position = _idle[n]
	if is_instance_valid(game) and is_instance_valid(game.hud):
		game.hud.set("force_board", false)
		game.hud.set("warming", false)
	if is_instance_valid(people):
		people.queue_free()

static func _show(n: GeometryInstance3D, on: bool) -> void:
	var it := n.get_instance()
	RenderingServer.instance_set_visible(it, on or n.is_visible_in_tree())
	RenderingServer.instance_set_ignore_culling(it, on)

static func _made() -> int:
	var n := 0
	for k: Performance.Monitor in [Performance.PIPELINE_COMPILATIONS_CANVAS, Performance.PIPELINE_COMPILATIONS_MESH, Performance.PIPELINE_COMPILATIONS_SURFACE, Performance.PIPELINE_COMPILATIONS_DRAW, Performance.PIPELINE_COMPILATIONS_SPECIALIZATION]:
		n += int(Performance.get_monitor(k))
	return n

## One in each outfit, each with another gun.
static func _people() -> Node3D:
	var all := Node3D.new()
	all.name = "Warm"
	var guns := Soldier.GUNS.keys()
	for i in maxi(Soldier.OUTFITS.size(), guns.size()):
		var s := Soldier.new(i, i)
		s._arm(guns[i % guns.size()])
		s.position = Vector3(i, 0.0, 0.0)
		all.add_child(s)
	# Godot draws each letter of a name when somebody has it for the first time.
	var l := Soldiers.tag()
	l.text = "ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789 .,-_!?'#&()[]<>+*/:"
	all.add_child(l)
	return all

## Each way of drawing that Godot makes a pipeline of its own for, as the HUD and the menus use them: pictures, lines, shapes with one colour and with one for each corner, boxes
## with round corners, letters, letters with a rim. So faint that nobody would see it if the loading screen were not there.
class Every:
	extends Control

	const FAINT := Color(1, 1, 1, 0.004)
	# Kept: what is drawn is only the name of it.
	var _mesh: ArrayMesh

	func _draw() -> void:
		var three: PackedVector2Array = [Vector2(10, 10), Vector2(30, 10), Vector2(20, 30)]
		var four: PackedVector2Array = [Vector2(10, 10), Vector2(30, 10), Vector2(30, 30), Vector2(10, 30)]
		var one: PackedColorArray = [FAINT]
		var picture := PlaceholderTexture2D.new()
		picture.size = Vector2(4, 4)
		for on: bool in [false, true]:
			draw_rect(Rect2(0, 0, 9, 9), FAINT, on)
			draw_circle(Vector2(20, 20), 9.0, FAINT, on, -1.0 if on else 2.0, true)
			draw_line(Vector2.ZERO, Vector2(20, 9), FAINT, 2.0, on)
			draw_polyline(three, FAINT, 2.0, on)
			draw_arc(Vector2(20, 20), 9.0, 0.0, 2.0, 12, FAINT, 2.0, on)
		draw_line(Vector2.ZERO, Vector2(20, 9), FAINT)
		draw_polyline(three, FAINT)
		draw_multiline(four, FAINT)
		draw_polyline_colors(three, [FAINT, FAINT, FAINT], 2.0)
		draw_primitive(three, one, [])
		draw_primitive(four, one, [])
		for shape: PackedVector2Array in [three, four]:
			var colours: PackedColorArray = []
			colours.resize(shape.size())
			colours.fill(FAINT)
			draw_colored_polygon(shape, FAINT)
			draw_polygon(shape, colours)
			draw_polygon(shape, colours, shape, picture)
			draw_colored_polygon(shape, FAINT, shape, picture)
		draw_texture_rect(picture, Rect2(0, 0, 9, 9), false, FAINT)
		draw_texture_rect(picture, Rect2(0, 0, 9, 9), true, FAINT)
		draw_texture_rect_region(picture, Rect2(0, 0, 9, 9), Rect2(0, 0, 2, 2), FAINT)
		for round_: int in [0, 4]:
			var box := StyleBoxFlat.new()
			box.bg_color = FAINT
			box.border_color = FAINT
			box.set_border_width_all(1)
			box.set_corner_radius_all(round_)
			box.shadow_color = FAINT
			box.shadow_size = round_
			box.skew = Vector2(0.1, 0.0) if round_ == 0 else Vector2.ZERO
			draw_style_box(box, Rect2(0, 0, 30, 20))
		_hud(picture)
		_letters()
		var font := get_theme_default_font()
		draw_string_outline(font, Vector2(0, 20), "0", HORIZONTAL_ALIGNMENT_LEFT, -1, 16, 2, FAINT)
		draw_string(font, Vector2(0, 20), "0", HORIZONTAL_ALIGNMENT_LEFT, -1, 16, FAINT)

	## How the HUD draws (ui/hud/ink.gd): stretched frames, shapes it keeps, and primitives with a picture on them.
	func _hud(picture: Texture2D) -> void:
		var three: PackedVector2Array = [Vector2(10, 10), Vector2(30, 10), Vector2(20, 30)]
		var four: PackedVector2Array = [Vector2(10, 10), Vector2(30, 10), Vector2(30, 30), Vector2(10, 30)]
		for mode: int in [RenderingServer.NINE_PATCH_STRETCH, RenderingServer.NINE_PATCH_TILE]:
			for middle: bool in [false, true]:
				RenderingServer.canvas_item_add_nine_patch(get_canvas_item(), Rect2(0, 0, 30, 20), Rect2(0, 0, 4, 4), picture.get_rid(), Vector2.ONE, Vector2.ONE, mode, mode, middle, FAINT)
		for shape: PackedVector2Array in [three, four]:
			var colours: PackedColorArray = []
			colours.resize(shape.size())
			colours.fill(FAINT)
			draw_primitive(shape, colours, shape, picture)
			draw_primitive(shape, colours, [])
		var parts := []
		parts.resize(Mesh.ARRAY_MAX)
		parts[Mesh.ARRAY_VERTEX] = three
		parts[Mesh.ARRAY_COLOR] = PackedColorArray([FAINT, FAINT, FAINT])
		parts[Mesh.ARRAY_INDEX] = PackedInt32Array([0, 1, 2])
		_mesh = ArrayMesh.new()
		_mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, parts, [], {}, Mesh.ARRAY_FLAG_USE_2D_VERTICES)
		draw_mesh(_mesh, null)

	## Every letter in every size of the HUD, and its signs and guns. Godot draws each letter on its own the first time, with its rim, and a whole line of them took five
	## milliseconds in the middle of a fight. The pictures are read from the disk when they are asked for, and stay.
	func _letters() -> void:
		HudInk.new(self).letters()
		for at: String in [HudInk.ICONS, HudInk.ARMS]:
			for file in ResourceLoader.list_directory(at):
				if file.get_extension() in ["png", "svg"]:
					var t := HudInk.picture(at + file)
					if t != null:
						draw_texture_rect(t, Rect2(0, 0, 9, 9), false, FAINT)
