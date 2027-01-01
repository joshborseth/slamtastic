class_name HudPlan
extends Control
## The place from above in flat colours, drawn once from the solids of the rules before a match: client/hud/radar.ts `draw`. From then on the picture is only turned.

## Pixels of the plan for a metre, and how many stay empty around it, so nothing smears beyond its edge.
const K := 14.0
const RIM := 2.0
const WALL := Color("1a1d20")
const EDGE := Color("f2f3f3")
## The ground each place is known for, quiet enough for both sides to stand out on it, then low things, then roofs.
const GROUND: Dictionary = {"foundry": [Color("a08f86"), Color("c2b4ac"), Color("74503f")]}
const PLAIN: Array = [Color("8f989f"), Color("b0b8bd"), Color("5a646c")]

var map: SlamMapData

static func size_of(m: SlamMapData) -> Vector2:
	return m.bounds.size * K + Vector2(RIM, RIM) * 2.0

## Makes the plan under `host` and hands it over once it is there, or null where nothing is drawn (the server, the tests).
static func make(host: Node, m: SlamMapData) -> Texture2D:
	if m == null or m.world == null or DisplayServer.get_name() == "headless":
		return null
	var port := SubViewport.new()
	port.size = Vector2i(size_of(m).ceil())
	port.transparent_bg = true
	port.disable_3d = true
	port.msaa_2d = Viewport.MSAA_4X
	port.render_target_update_mode = SubViewport.UPDATE_ONCE
	var plan := HudPlan.new()
	plan.map = m
	plan.size = port.size
	port.add_child(plan)
	host.add_child(port)
	await RenderingServer.frame_post_draw
	await RenderingServer.frame_post_draw
	if not is_instance_valid(port):
		return null
	var img := port.get_texture().get_image()
	port.queue_free()
	if img == null or img.is_empty():
		return null
	# The small map shows it at less than half its size.
	img.convert(Image.FORMAT_RGBA8)
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)

func _box(s: SlamBrush, c: Color, grow: float) -> void:
	var w := (s.x1 - s.x0) * K
	var h := (s.z1 - s.z0) * K
	var at := Vector2((s.x0 + s.x1) * 0.5 - map.bounds.position.x, (s.z0 + s.z1) * 0.5 - map.bounds.position.y) * K + Vector2(RIM, RIM)
	draw_set_transform(at, -s.yaw if s.kind == 5 else 0.0)
	if s.kind == 6:
		draw_circle(Vector2.ZERO, maxf(0.0, w * 0.5 + grow), c)
	elif w + 2.0 * grow > 0.0 and h + 2.0 * grow > 0.0:
		draw_rect(Rect2(-w * 0.5 - grow, -h * 0.5 - grow, w + 2.0 * grow, h + 2.0 * grow), c)

func _draw() -> void:
	var of: Array = GROUND.get(map.id, PLAIN)
	var w := map.world
	var walls: Array[SlamBrush] = []
	var low: Array[SlamBrush] = []
	var stages: Array[SlamBrush] = []
	# A little of the dark under it shows through, so it never outshines who stands on it.
	var ground := (of[0] as Color).lerp(HudInk.NIGHT, 0.2)
	if w.gnx > 0:
		for j in int(map.bounds.size.y * 2.0):
			for i in int(map.bounds.size.x * 2.0):
				var y := w.land_at(map.bounds.position.x + (i + 0.5) * 0.5, map.bounds.position.y + (j + 0.5) * 0.5)
				if y > -900.0:
					draw_rect(Rect2(Vector2(i, j) * 0.5 * K + Vector2(RIM, RIM), Vector2(K, K) * 0.5), Color("2387ab") if y < w.water else ground)
	for i in w.count:
		var s := w.solid(i)
		var slim := minf(s.x1 - s.x0, s.z1 - s.z0)
		# What has no look of its own stands for a model: a truck, a furnace, a flight of steps. The narrow ones are only its corners.
		if s.flags & (SlamK.CLIP | SlamK.SHOT) != 0 or (map.mat_of(i) == "" and slim < 0.6):
			continue
		var y := w.land_at((s.x0 + s.x1) * 0.5, (s.z0 + s.z1) * 0.5) if w.gnx > 0 else 0.0
		var top := s.y1 - y
		if s.y0 - y > 1.6 or top < -0.5:
			continue
		# Wide and no higher than a chest: steps lead up to it, people walk there.
		if top > 0.95 and top < 1.7 and slim > 2.5:
			stages.append(s)
		if top > 0.95:
			walls.append(s)
		elif top > 0.25:
			low.append(s)
		elif w.gnx == 0:
			_box(s, ground, 0.0)
	# One bright line around everything that joins, then its dark middle. What is smaller than a step is only a low thing.
	var small := func(s: SlamBrush) -> bool:
		return minf(s.x1 - s.x0, s.z1 - s.z0) < 0.75 and maxf(s.x1 - s.x0, s.z1 - s.z0) < 1.0
	for s in low:
		_box(s, of[1], 0.0)
	for s in walls:
		if not small.call(s):
			_box(s, EDGE, 1.6)
	for s in walls:
		_box(s, WALL, 0.0 if small.call(s) else -1.2)
	for s in walls:
		if s.kind > 0 and s.kind < 5:
			_box(s, of[2], -1.2)
	for s in stages:
		_box(s, of[2], -1.2)
	# What stands on a stage is there again.
	for s in walls:
		if s.kind != 0 or stages.has(s):
			continue
		for t in stages:
			if absf(s.y0 - t.y1) < 0.1 and s.x0 < t.x1 and s.x1 > t.x0 and s.z0 < t.z1 and s.z1 > t.z0:
				_box(s, WALL, 0.0)
				break
	draw_set_transform(Vector2.ZERO)
