class_name HudInk
extends RefCounted
## Draws on a control the way client/hud/ink.ts draws on the screen: leaning slabs, arcs, signs and words, all measured in steps of the HUD.
## One step `E` grows with the screen, so 720p and 1440p look alike. The parts of the HUD say each time they are drawn what stands where.
##
## What is drawn here must not make anything new on the card, for it is drawn in every frame of a fight. Godot makes new buffers each time for every polygon, arc, circle, line of
## many points and StyleBoxFlat: that alone took five milliseconds a frame. Rects, pictures, stretched frames (`_box`), primitives of up to four points and kept shapes (`_kept`) cost none.
## tests/hud/test_ink.gd looks after it. A part that does not change says so with `still()`, see part.gd.

const INK := Color("f7f8f8")
const WHITE := Color.WHITE
const SOFT := Color("ccd0d3")
const ALARM := Color("ff4a33")
const RED := Color("ff3a24")
const BAD := Color("ff6552")
const DULL := Color("8b9499")
## Contested, and the bomb. The one warm colour, and never a letter of a menu.
const FIGHT := Color("ffb02e")
## What is now, next or yours: the mint of the menus.
const HOT := UiKit.MINT
const NIGHT := Color("070708")
## Letters on something bright.
const DARK := Color("0b0f14")
const LETHAL := Color("ffa35c")
const TACTICAL := Color("7fd6ff")
## Slabs lean like the big letters do.
const LEAN := 0.17632698

## Weight, size in steps, and whether it leans: the faces of client/hud/sheet.ts.
const TINY := 0
const BODY := 1
const BOLD := 2
const LEAD := 3
const SCORE := 4
const COUNT := 5
const BIG := 6
const WORD := 7
const HUGE := 8
const FACES: Array = [[600, 0.94, false], [600, 1.16, false], [800, 1.14, false], [800, 1.62, false], [800, 2.25, false], [800, 2.5, true], [800, 3.9, true], [800, 2.7, true], [800, 8.0, true]]

const ICONS := "res://ui/hud/icons/"
const ARMS := "res://ui/hud/arms/"

## The two sides as the player chose them. hud.gd sets them from the settings.
static var ours: Color = UiKit.OURS
static var theirs: Color = UiKit.THEIRS

static var _fonts: Dictionary = {}
static var _caps: Dictionary = {}
static var _lines: Dictionary = {}
static var _pictures: Dictionary = {}

## The screen in units of the canvas, one step of the HUD, and how thick one real pixel is. All parts share them.
static var W: float = 1920.0
static var H: float = 1080.0
static var E: float = 18.6
static var real: float = 1.0
## How far things stay away from the sides, and from the upper and lower edge.
static var X: float = 32.0
static var Y: float = 22.0

## Nothing here may make a buffer on the card while the game runs. Godot does that for everything it calls a polygon, and a box with a style, an arc and a triangle array are
## some: each time they are drawn the processor fills new memory for them, and where it has to hand that over the card's queue it waits. A HUD of a hundred and fifty of them took
## longer than the fight behind it. What stays: pictures, boxes in nine parts and shapes of up to four corners, which are a line in one long table that Godot sends anyway,
## and meshes that are made once and kept (`arc`, `cone`).
static var _soft: Texture2D
static var _disc: Texture2D
static var _meshes: Dictionary = {}
static var _older: Dictionary = {}
## How many meshes were made so far. Tests ask.
static var made: int = 0
## How large the picture of a disc is, to its middle, and how wide the edge is that is laid around it.
const DISC: int = 64

var on: CanvasItem
## Everything drawn after this is set gets that much fainter.
var fade: float = 1.0
## What is drawn stands so far from the corner of the screen: for parts that are only as large as what they show.
var from: Vector2 = Vector2.ZERO

func _init(item: CanvasItem) -> void:
	on = item

## `size` is the screen in units of the canvas, `scale` how many real pixels one of them takes, `wish` how large the player wants the HUD, `edge` how much more room around it, as a part of the height.
static func measure(size: Vector2, scale: float, wish: float = 1.0, edge: float = 0.0) -> void:
	W = size.x
	H = size.y
	var s := maxf(scale, 0.01)
	real = 1.0 / s
	E = minf(maxf(13.0 / s, minf(H * 0.0172, W * 0.0097)) * wish, W / 82.0)
	# On very wide screens the sides come closer together.
	X = roundf(maxf(0.017 * W, (W - 2.0 * H) / 2.0) + edge * H)
	Y = roundf((0.02 + edge) * H)

## The thinnest line there is.
static func px() -> float:
	return maxf(real, roundf(E / 13.0))

## Put on a whole pixel, so an upright edge is sharp.
static func snap(v: float) -> float:
	return roundf(v / real) * real

func tint(c: Color, a: float) -> Color:
	return Color(c.r, c.g, c.b, c.a * a * fade)

# ---- Shapes ----

## White with an edge that is clear: drawn in nine parts, its rim is one pixel wide however large the box is, so that a side that leans is smooth.
static func _rim() -> Texture2D:
	if _soft == null:
		# The parts meet where there is white on both sides, or the clear rim would run into the stretched middle.
		var i := Image.create_empty(6, 6, false, Image.FORMAT_RGBA8)
		i.fill(Color(1, 1, 1, 0))
		i.fill_rect(Rect2i(1, 1, 4, 4), Color.WHITE)
		_soft = ImageTexture.create_from_image(i)
	return _soft

## A box of any turn and lean with a smooth edge: `t` puts it where it belongs, `half` is half its size.
func _box(t: Transform2D, half: Vector2, c: Color) -> void:
	var item := on.get_canvas_item()
	# One pixel of the picture is one of the screen, and the middle of its rim lies on the edge.
	var s := real
	t.x *= s
	t.y *= s
	half = half / s + Vector2.ONE
	RenderingServer.canvas_item_add_set_transform(item, t)
	RenderingServer.canvas_item_add_nine_patch(item, Rect2(-half, half * 2.0), Rect2(0, 0, 6, 6), _rim().get_rid(), Vector2(2, 2), Vector2(2, 2), RenderingServer.NINE_PATCH_STRETCH, RenderingServer.NINE_PATCH_STRETCH, true, c)
	RenderingServer.canvas_item_add_set_transform(item, Transform2D.IDENTITY)

## A filled box, from its upper left corner. `lean` is how far it leans to the right for each step of height.
func slab(x: float, y: float, w: float, h: float, c: Color, a: float = 1.0, lean: float = 0.0) -> void:
	if w <= 0.0 or h <= 0.0 or a * fade < 0.004:
		return
	if lean == 0.0:
		on.draw_rect(Rect2(x - from.x, y - from.y, w, h), tint(c, a))
		return
	_box(Transform2D(Vector2.RIGHT, Vector2(-lean, 1.0), Vector2(x + w * 0.5, y + h * 0.5) - from), Vector2(w, h) * 0.5, tint(c, a))

## Many slabs alike in a row, each `step` after the last: one word to the card where they lean and not one for each.
func slabs(many: int, step: float, x: float, y: float, w: float, h: float, c: Color, a: float, lean: float) -> void:
	if many <= 0 or a * fade < 0.004:
		return
	var item := on.get_canvas_item()
	var half := Vector2(w, h) * 0.5 / real + Vector2.ONE
	var tone := tint(c, a)
	RenderingServer.canvas_item_add_set_transform(item, Transform2D(Vector2(real, 0.0), Vector2(-lean, 1.0) * real, Vector2(x + w * 0.5, y + h * 0.5) - from))
	for i in many:
		RenderingServer.canvas_item_add_nine_patch(item, Rect2(Vector2(i * step / real, 0.0) - half, half * 2.0), Rect2(0, 0, 6, 6), _rim().get_rid(), Vector2(2, 2), Vector2(2, 2), RenderingServer.NINE_PATCH_STRETCH, RenderingServer.NINE_PATCH_STRETCH, true, tone)
	RenderingServer.canvas_item_add_set_transform(item, Transform2D.IDENTITY)

## A box whose two sides lean by themselves: so much is cut off the left and the right one towards the bottom, or below zero towards the top.
func plate(x: float, y: float, w: float, h: float, c: Color, a: float, left: float, right: float) -> void:
	if w <= 0.0 or a * fade < 0.004:
		return
	shape([Vector2(x - minf(left, 0.0), y), Vector2(x + w + minf(right, 0.0), y), Vector2(x + w - maxf(right, 0.0), y + h), Vector2(x + maxf(left, 0.0), y + h)], c, a)

## Any shape without dents, its corners clockwise, with soft edges: a rim of one pixel that fades away.
func shape(at: PackedVector2Array, c: Color, a: float) -> void:
	var n := at.size()
	var full := tint(c, a)
	var none := Color(full, 0.0)
	var item := on.get_canvas_item()
	var inner: PackedVector2Array = []
	var outer: PackedVector2Array = []
	for i in n:
		var p := at[i]
		var u := (p - at[(i + n - 1) % n]).normalized()
		var v := (at[(i + 1) % n] - p).normalized()
		var out := Vector2(u.y, -u.x) + Vector2(v.y, -v.x)
		out *= real * 0.5 / maxf(0.25, out.length_squared() * 0.5)
		inner.append(p - out - from)
		outer.append(p + out - from)
	var whole: PackedColorArray = [full]
	for i in range(1, n - 1, 2):
		if i + 2 < n:
			RenderingServer.canvas_item_add_primitive(item, [inner[0], inner[i], inner[i + 1], inner[i + 2]], whole, [], RID())
		else:
			RenderingServer.canvas_item_add_primitive(item, [inner[0], inner[i], inner[i + 1]], whole, [], RID())
	var fades: PackedColorArray = [full, none, none, full]
	for i in n:
		var j := (i + 1) % n
		RenderingServer.canvas_item_add_primitive(item, [inner[i], outer[i], outer[j], inner[j]], fades, [], RID())

## A box about its middle, turned clockwise, `hw` and `hd` half as wide and as high as it is. With `thick` it has a line around it, and `fill` says how solid the rest is.
func quad(x: float, y: float, hw: float, hd: float, turn: float, c: Color, a: float = 1.0, fill: float = 1.0, thick: float = 0.0) -> void:
	var t := Transform2D(turn, Vector2(x, y))
	if fill > 0.0:
		_box(Transform2D(turn, Vector2(x, y) - from), Vector2(hw, hd), tint(c, a * fill))
	if thick > 0.0:
		var q := thick * 0.5
		var w := hw - q
		var d := hd - q
		for e: Array in [[Vector2(-hw, -d), Vector2(hw, -d)], [Vector2(-hw, d), Vector2(hw, d)], [Vector2(-w, -d + q), Vector2(-w, d - q)], [Vector2(w, -d + q), Vector2(w, d - q)]]:
			var p := t * (e[0] as Vector2)
			var r := t * (e[1] as Vector2)
			line(p.x, p.y, r.x, r.y, thick, c, a)

## A straight line of some thickness.
func line(x0: float, y0: float, x1: float, y1: float, thick: float, c: Color, a: float = 1.0) -> void:
	if a * fade < 0.004:
		return
	on.draw_line(Vector2(x0, y0) - from, Vector2(x1, y1) - from, tint(c, a), thick, x0 != x1 and y0 != y1)

## Part of a ring about a place. Angles go clockwise from the right, `half` is half of it. With `slim` it runs out thinly to both sides. `soft` is how wide its edge fades.
func arc(x: float, y: float, r0: float, r1: float, mid: float, half: float, c: Color, a: float = 1.0, soft: float = 1.0, slim: bool = false) -> void:
	if half <= 0.0 or r1 < real * 0.5 or a * fade < 0.004:
		return
	# A full disc is a picture: those grow and shrink all the time.
	if half >= PI and r0 <= 0.0 and soft <= 1.0:
		_dot(Vector2(x, y) - from, r1, tint(c, a))
		return
	var k := _stretch(r1)
	RenderingServer.canvas_item_add_mesh(on.get_canvas_item(), ring(r0, r1, half, soft, slim).get_rid(), Transform2D(mid, Vector2(k, k), 0.0, Vector2(x, y) - from), tint(c, a), RID())

## How much a kept ring of about this size has to be stretched to be as large as `r1`.
static func _stretch(r1: float) -> float:
	return r1 / (real * exp(roundi(log(maxf(r1, real * 0.25) / real) / GROWS) * GROWS))

## The kept shape `arc` draws this with. Each part of the HUD asks for all of its own behind the loading screen, in `prepare`.
static func ring(r0: float, r1: float, half: float, soft: float = 1.0, slim: bool = false) -> ArrayMesh:
	var h := minf(half, PI)
	# So fine that nobody sees the steps, and so coarse that there are not too many: half a pixel along the rim, a few hundredths of its width.
	# What grows or shrinks takes one of nearly the same size and stretches it by a hundredth or two. Where an arc runs out to nothing nobody sees how far it goes, to a degree or so.
	var q := real * 0.25
	var size := roundi(log(maxf(r1, q) / real) / GROWS)
	var r := real * exp(size * GROWS)
	var turn := 0.025 if slim else maxf(1.0 / 180.0, 2.0 * q / r)
	var wide := roundi(log(maxf(r1 - r0, q) / real) / 0.06) if r0 > 0.0 else -999
	var key := [size, wide, roundi(h / turn), roundi(log(maxf(1.0, soft / real)) / 0.12), slim]
	var m := _kept(key)
	if m == null:
		m = _keep(key, _ring(maxf(0.0, r - real * exp(wide * 0.06)) if r0 > 0.0 else 0.0, r, PI if h >= PI else maxf(key[2], 1) * turn, real * exp(key[3] * 0.12), slim))
	return m

## From one size of kept rings to the next, as a logarithm.
const GROWS: float = 0.04

## A disc. Its picture has smaller ones of itself, so its edge is about one pixel wide at any size.
func _dot(at: Vector2, r: float, c: Color) -> void:
	var s := Vector2.ONE * r / ROOM
	on.draw_texture_rect(_disc, Rect2(at - s, s * 2.0), false, c)

## Makes the two pictures, which takes a moment: not in a fight.
static func prepare() -> void:
	_rim()
	if _disc != null:
		return
	var i := Image.create_empty(DISC * 2, DISC * 2, false, Image.FORMAT_RGBA8)
	for y in DISC * 2:
		for x in DISC * 2:
			var far := Vector2(x + 0.5 - DISC, y + 0.5 - DISC).length()
			i.set_pixel(x, y, Color(1, 1, 1, clampf(DISC * ROOM - far + 0.5, 0.0, 1.0)))
	i.generate_mipmaps()
	_disc = ImageTexture.create_from_image(i)

## How much of the picture of a disc the disc fills.
const ROOM: float = 0.94

## The mesh of this key if there is one. What was asked for lately is in the first drawer, what was not in the second, and that is thrown away when the first is full:
## a part of the HUD may still show a mesh it drew a second ago.
static func _kept(key: Variant) -> ArrayMesh:
	if _meshes.has(key):
		return _meshes[key]
	return _keep(key, _older[key], 0) if _older.has(key) else null

static func _keep(key: Variant, m: ArrayMesh, new: int = 1) -> ArrayMesh:
	if _meshes.size() >= 3000:
		_older = _meshes
		_meshes = {}
	_meshes[key] = m
	made += new
	return m

static func _mesh(points: PackedVector2Array, colors: PackedColorArray, index: PackedInt32Array) -> ArrayMesh:
	var all := []
	all.resize(Mesh.ARRAY_MAX)
	all[Mesh.ARRAY_VERTEX] = points
	all[Mesh.ARRAY_COLOR] = colors
	all[Mesh.ARRAY_INDEX] = index
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, all, [], {}, Mesh.ARRAY_FLAG_USE_2D_VERTICES)
	return m

static func _ring(r0: float, r1: float, h: float, soft: float, slim: bool) -> ArrayMesh:
	var whole := h >= PI
	var n := clampi(ceili(h * sqrt(r1 / real) * 1.3), 4, 72)
	var none := Color(1, 1, 1, 0)
	var q := soft * 0.5
	var points: PackedVector2Array = []
	var colors: PackedColorArray = []
	var index: PackedInt32Array = []
	var middle := (r0 + r1) * 0.5
	for i in n + 1:
		var k := float(i) / n * 2.0 - 1.0
		var way := Vector2.from_angle(k * h)
		var d := (r1 - r0) * 0.5 * (maxf(0.0, 1.0 - k * k) if slim else 1.0)
		points.append_array([way * maxf(0.0, middle - d - q), way * maxf(0.0, middle - d + minf(q, d)), way * (middle + d - minf(q, d)), way * (middle + d + q)])
		var end := none if slim and absf(k) == 1.0 else Color.WHITE
		colors.append_array([Color.WHITE if r0 <= 0.0 else none, end, end, none])
		if i < n:
			var b := i * 4
			for j in 3:
				index.append_array([b + j, b + j + 1, b + j + 5, b + j, b + j + 5, b + j + 4])
	# The two ends are soft as well.
	if not whole and not slim:
		for i: int in [0, n]:
			var b := i * 4
			var side := Vector2.from_angle((-h if i == 0 else h) + (-PI / 2.0 if i == 0 else PI / 2.0)) * real
			var o := points.size()
			points.append_array([points[b + 1] + side, points[b + 2] + side])
			colors.append_array([none, none])
			index.append_array([b + 1, b + 2, o + 1, b + 1, o + 1, o])
	return _mesh(points, colors, index)

## Light that spreads from a place, strongest there.
func cone(x: float, y: float, r: float, mid: float, half: float, c: Color, a: float = 1.0) -> void:
	var key := roundi(half * 180.0)
	var m := _kept(key)
	if m == null:
		var points: PackedVector2Array = [Vector2.ZERO]
		var colors: PackedColorArray = [Color.WHITE]
		var index: PackedInt32Array = []
		for i in 7:
			points.append(Vector2.from_angle((i / 3.0 - 1.0) * half))
			colors.append(Color(1, 1, 1, 0))
			if i < 6:
				index.append_array([0, i + 1, i + 2])
		m = _keep(key, _mesh(points, colors, index))
	RenderingServer.canvas_item_add_mesh(on.get_canvas_item(), m.get_rid(), Transform2D(mid, Vector2(r, r), 0.0, Vector2(x, y) - from), tint(c, a), RID())

# ---- Signs ----

static func picture(path: String) -> Texture2D:
	if not _pictures.has(path):
		_pictures[path] = load(path) if ResourceLoader.exists(path) else null
	return _pictures[path]

## A sign about its middle, `size` high. `shade` is the dark under it.
func sign_(name: String, x: float, y: float, size: float, c: Color, a: float = 1.0, shade: float = 0.85, turn: float = 0.0) -> void:
	var t := picture(ICONS + name + ".svg")
	if t == null or a * fade < 0.004 or size <= 0.0:
		return
	_stamp(t, Vector2(x, y) - from, Vector2(size, size), c, a, shade, turn)

func _stamp(t: Texture2D, at: Vector2, size: Vector2, c: Color, a: float, shade: float, turn: float) -> void:
	if turn != 0.0:
		on.draw_set_transform(at, turn)
		at = Vector2.ZERO
	var box := Rect2(at - size * 0.5, size)
	if shade > 0.0:
		var q := 0.09 * E
		on.draw_texture_rect(t, box.grow(q), false, tint(NIGHT, 0.42 * shade * a))
	on.draw_texture_rect(t, box, false, tint(c, a))
	if turn != 0.0:
		on.draw_set_transform(Vector2.ZERO)

## What a gun measures on a box `size` high and as wide as client/hud/arms.ts draws them. The knife is 20.
static func arm_size(gun: int, size: float) -> Vector2:
	var t := picture("%sarm%d.png" % [ARMS, gun])
	if t == null:
		return Vector2.ZERO
	var k := minf(size / t.get_height(), size * 640.0 / 224.0 / t.get_width()) * 0.96
	return t.get_size() * k

## A gun from its side, muzzle to the right, or to the left when `flip`.
func arm(gun: int, x: float, y: float, size: float, c: Color, a: float = 1.0, flip: bool = false) -> void:
	var t := picture("%sarm%d.png" % [ARMS, gun])
	if t == null or a * fade < 0.004:
		return
	var s := arm_size(gun, size)
	var box := Rect2(Vector2(x, y) - from - s * 0.5, s)
	if flip:
		box.size.x = -box.size.x
	on.draw_texture_rect(t, Rect2(box.position + Vector2(0.0, 0.07 * E), box.size), false, tint(NIGHT, 0.5 * a))
	on.draw_texture_rect(t, box, false, tint(c, a))

# ---- Words ----

static func _file(name: String) -> Font:
	var path := "res://ui/theme/fonts/%s.woff2" % name
	return load(path) if ResourceLoader.exists(path) else null

## The letters of the game have no digits of their own: those come from a second file, and whatever is in neither from Godot's own font.
## `room` is added to every space, in pixels: theirs are so narrow that two words read as one when they are small.
static func font(weight: int, italic: bool, room: int = 0) -> Font:
	var key := (weight * 2 + int(italic)) * 64 + room
	if _fonts.has(key):
		return _fonts[key]
	var slant := Transform2D(Vector2(1.0, 0.0), Vector2(0.25, 1.0), Vector2.ZERO)
	var made: Array[Font] = []
	for name: String in ["slam-%d" % weight, "digits-%d" % weight]:
		var f := _file(name)
		if f == null:
			continue
		var v := FontVariation.new()
		v.base_font = f
		if italic:
			v.variation_transform = slant
		v.spacing_space = room
		made.append(v)
	var last := FontVariation.new()
	last.base_font = ThemeDB.fallback_font
	last.variation_embolden = 0.6 if weight > 600 else 0.2
	if italic:
		last.variation_transform = slant
	made.append(last)
	for i in made.size() - 1:
		made[i].fallbacks = made.slice(i + 1)
	_fonts[key] = made[0]
	return made[0]

## How high the capitals of a font are, as a part of its size.
static func _cap(f: Font) -> float:
	if not _caps.has(f):
		var ts := TextServerManager.get_primary_interface()
		var rid := f.get_rids()[0]
		var g := ts.font_get_glyph_index(rid, 100, "H".unicode_at(0), 0)
		ts.font_render_glyph(rid, Vector2i(100, 0), g)
		var up := -ts.font_get_glyph_offset(rid, Vector2i(100, 0), g).y / 100.0
		_caps[f] = up if up > 0.4 and up < 1.0 else 0.72
	return _caps[f]

static func _line(face: int, s: String, scale: float) -> TextLine:
	var of: Array = FACES[face]
	var size := maxi(1, roundi(E * (of[1] as float) * scale))
	var key := face * 1024 + size
	var shelf: Dictionary = _lines.get_or_add(key, {})
	if shelf.has(s):
		return shelf[s]
	if shelf.size() > 300:
		shelf.clear()
	var l := TextLine.new()
	l.add_string(s, font(of[0], of[2], mini(63, roundi(size * 0.07))), size)
	shelf[s] = l
	return l

## All the fonts there are so far, for whoever counts their letters.
static func fonts() -> Array:
	return _fonts.values()

## Forgets the words it has laid out: the screen has another size.
static func forget() -> void:
	ready_for = 0.0
	_lines.clear()
	_older = _meshes
	_meshes = {}

## How large the words of the HUD are, by face: each size has letters of its own, and they are drawn behind the loading screen (game/warm.gd). tests/game/test_nothing_new.gd finds one that is missing.
const SCALES: Dictionary = {TINY: [1.0, 0.92, 0.9, 1.06], BODY: [1.0, 0.95, 0.98], BOLD: [1.0, 0.94, 1.06, 1.08, 1.1, 1.2, 1.25], LEAD: [1.0, 0.9, 0.92, 0.94, 0.96, 1.02, 1.06, 1.14], SCORE: [1.0, 0.86], COUNT: [1.0], BIG: [1.0], WORD: [0.7, 0.9, 0.95], HUGE: [0.88, 1.0, 1.25]}
const LETTERS := "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+-/:.!?%',&"
## The fonts draw some letters that follow each other as one, and a space at which no line ends is a sign of its own.
const JOINED := "ff fi fl ffi ffl fj tt Th\u00a0"

## Draws all of them, so that nobody sees it.
func letters() -> void:
	for face: int in SCALES:
		for scale: float in SCALES[face]:
			var size := roundi(E * (FACES[face][1] as float) * scale)
			# Large ones are only ever capitals or numbers.
			for s: String in [LETTERS, LETTERS.to_lower(), JOINED] if face not in [HUGE, BIG, COUNT, SCORE] else [LETTERS] if face == HUGE else ["0123456789+-/"]:
				text(face, s, 0.0, size, INK, 0.005 / maxf(fade, 0.01), 0.0, scale)

static func wide(face: int, s: String, scale: float = 1.0) -> float:
	return _line(face, s, scale).get_line_width() if s != "" else 0.0

## Writes. `y` is the middle of the capitals; `align` 0 begins at x, 0.5 stands in the middle of it, 1 ends there. `pop` makes it larger about that place for a moment. Returns how wide it is.
func text(face: int, s: String, x: float, y: float, c: Color, a: float = 1.0, align: float = 0.0, scale: float = 1.0, shade: float = 0.85, pop: float = 1.0) -> float:
	if s == "":
		return 0.0
	var l := _line(face, s, scale)
	var w := l.get_line_width()
	if a * fade < 0.004:
		return w
	var of: Array = FACES[face]
	var size := roundi(E * (of[1] as float) * scale)
	var base := _cap(font(of[0], of[2])) * size * 0.5 - l.get_line_ascent()
	var item := on.get_canvas_item()
	var at := Vector2(x - w * align, y + base) - from
	if pop != 1.0:
		on.draw_set_transform(Vector2(x, y) - from, 0.0, Vector2(pop, pop))
		at = Vector2(-w * align, base)
	else:
		at = Vector2(snap(at.x), snap(at.y))
	if shade > 0.0:
		l.draw_outline(item, at + Vector2(0.0, 0.04 * E), maxi(2, roundi(0.2 * E)), tint(NIGHT, 0.8 * shade * a))
	l.draw(item, at, tint(c, a))
	if pop != 1.0:
		on.draw_set_transform(Vector2.ZERO)
	return w

# ---- Keys and buttons ----

## The key or button of an action, `high` high, from `x` on. Returns how wide it is, which `cap_wide` says without drawing.
func cap(name: String, x: float, y: float, high: float, a: float = 1.0) -> float:
	if name == "":
		return 0.0
	var w := cap_wide(name, high)
	var round := name.length() == 1 and name in "ABXY"
	var at := Vector2(x + w * 0.5, y) - from
	var half := Vector2(w, high) * 0.5
	var r := high * (0.5 if round else 0.18)
	_rounded(at, half, r, tint(Color("8f9aa5"), a))
	_rounded(at, half - Vector2.ONE * px(), r - px(), tint(Color("1b222a"), a))
	text(BOLD, name, x + w * 0.5, y, INK, a, 0.5, high * 0.5 / (1.14 * 0.729 * E), 0.0)
	return w

static func cap_wide(name: String, high: float) -> float:
	return maxf(high, wide(BOLD, name, high * 0.5 / (1.14 * 0.729 * E)) + high * 0.6) if name != "" else 0.0

## Makes what `cap` draws one so high with.
static func cap_ready(high: float) -> void:
	for r: float in [high * 0.5, high * 0.18]:
		_corner(r)
		_corner(r - px())

## A box with round corners about its middle: a picture of its own for each size of corner, in nine parts.
static func _corner(r: float) -> int:
	var n := clampi(roundi(r / real), 1, 64)
	if not _corners.has(n):
		made += 1
		var side := 2 * n + 4
		var i := Image.create_empty(side, side, false, Image.FORMAT_RGBA8)
		for y in side:
			for x in side:
				var far := Vector2(maxf(absf(x + 0.5 - side * 0.5) - 1.0, 0.0), maxf(absf(y + 0.5 - side * 0.5) - 1.0, 0.0)).length()
				i.set_pixel(x, y, Color(1, 1, 1, clampf(n - far + 0.5, 0.0, 1.0)))
		_corners[n] = ImageTexture.create_from_image(i)
	return n

func _rounded(at: Vector2, half: Vector2, r: float, c: Color) -> void:
	var n := _corner(r)
	var item := on.get_canvas_item()
	var t: Texture2D = _corners[n]
	var size := half / real + Vector2.ONE
	var edge := Vector2.ONE * (n + 1)
	RenderingServer.canvas_item_add_set_transform(item, Transform2D(0.0, Vector2(real, real), 0.0, at))
	RenderingServer.canvas_item_add_nine_patch(item, Rect2(-size, size * 2.0), Rect2(Vector2.ZERO, t.get_size()), t.get_rid(), edge, edge, RenderingServer.NINE_PATCH_STRETCH, RenderingServer.NINE_PATCH_STRETCH, true, c)
	RenderingServer.canvas_item_add_set_transform(item, Transform2D.IDENTITY)

static var _corners: Dictionary = {}
## The step of the HUD for which all shapes are there already, see Hud.prepare.
static var ready_for: float = 0.0

# ---- Small helpers, client/hud/say.ts ----

## Quick at first, then settling.
static func ease_(k: float) -> float:
	return 1.0 - pow(1.0 - clampf(k, 0.0, 1.0), 3.0)

## A step from `a` towards `b`, as fast as `speed` says, whatever the frame rate.
static func part(a: float, b: float, dt: float, speed: float) -> float:
	return b if absf(b - a) < 0.002 else a + (b - a) * (1.0 - exp(-dt * speed))
