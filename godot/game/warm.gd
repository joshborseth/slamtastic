class_name MatchWarm
extends CanvasLayer
## Draws everything a match can show once, behind the loading screen, so that nothing stops the picture when it is seen for the first time in a fight.
##
## What Godot does by itself (4.4 and later): it makes a pipeline ready for every surface as soon as its node is in the tree, seen or not. What it does not do:
##   * the card's driver puts off a part of the work, and the pictures of a thing may not be on the card, until somebody draws with them. So for a few frames nothing is
##     left out of the picture, wherever it stands and whether or not its node is visible: the guns in the bag, frags, the bomb, all of the map.
##   * nothing is made ready for what is flat, the HUD. So every way of drawing it uses is used here once, and its sheets and the table of scores are shown.
##   * nobody has somebody in every outfit and with every gun around. So four stand there.
## No node is told to be visible, only the renderer: whoever owns a node would take it back in the same frame, or be confused.

## Enough for what is asked for in one frame to be drawn in the next, on a card that is two frames behind.
const FRAMES: int = 3
## Pipelines are still being made on other threads when the last thing was drawn. So long we wait for them at most, in seconds.
const MOST: float = 4.0
## As long nothing new was made, and it is over.
const CALM: int = 5

## The maps it was done for. What is ready stays ready until the game ends.
static var _done: Dictionary[String, bool] = {}
## Also without a screen: for tests.
static var always: bool = false

var _forced: Array[GeometryInstance3D] = []
var _flat: Array[CanvasItem] = []

## Does it for the scene of this match, and comes back when it is over.
static func run(game: ClientGame, map: String) -> void:
	if _done.has(map) or (DisplayServer.get_name() == "headless" and not always):
		return
	_done[map] = true
	var w := MatchWarm.new()
	# Under the loading screen, and over the HUD.
	w.layer = 11
	game.add_child(w)
	await w._all(game)
	if is_instance_valid(w):
		w.queue_free()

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
		for n in game.hud.find_children("*", "ColorRect", true, false):
			_flat.append(n)
	for i in FRAMES:
		# Whoever hides a thing in its own frame hides it again: so it is said in each of them, after everybody else.
		for n in _forced:
			if is_instance_valid(n) and n.is_inside_tree():
				_show(n, true)
		for c in _flat:
			if is_instance_valid(c):
				RenderingServer.canvas_item_set_visible(c.get_canvas_item(), true)
		every.queue_redraw()
		await tree.process_frame
	var calm := 0
	var made := _made()
	var till := Time.get_ticks_msec() + int(MOST * 1000.0)
	while calm < CALM and Time.get_ticks_msec() < till:
		await tree.process_frame
		var now := _made()
		calm = calm + 1 if now == made else 0
		made = now
	for n in _forced:
		if is_instance_valid(n):
			_show(n, false)
	for c in _flat:
		if is_instance_valid(c):
			RenderingServer.canvas_item_set_visible(c.get_canvas_item(), c.visible)
	if is_instance_valid(game) and is_instance_valid(game.hud):
		game.hud.set("force_board", false)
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
	return all

## Each way of drawing that Godot makes a pipeline of its own for, as the HUD and the menus use them: pictures, lines, shapes with one colour and with one for each corner, boxes
## with round corners, letters, letters with a rim. So faint that nobody would see it if the loading screen were not there.
class Every:
	extends Control

	const FAINT := Color(1, 1, 1, 0.004)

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
		var font := get_theme_default_font()
		draw_string_outline(font, Vector2(0, 20), "0", HORIZONTAL_ALIGNMENT_LEFT, -1, 16, 2, FAINT)
		draw_string(font, Vector2(0, 20), "0", HORIZONTAL_ALIGNMENT_LEFT, -1, 16, FAINT)
