class_name HudInk
extends RefCounted
## Draws on a control the way client/hud/ink.ts draws on the screen: leaning slabs, arcs, signs and words, all measured in steps of the HUD.
## One step `E` grows with the screen, so 720p and 1440p look alike. The parts of the HUD say each time they are drawn what stands where.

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

var on: CanvasItem
## Everything drawn after this is set gets that much fainter.
var fade: float = 1.0
## What is drawn stands so far from the corner of the screen: for parts that are only as large as what they show.
var from: Vector2 = Vector2.ZERO
var _slab := StyleBoxFlat.new()

func _init(item: CanvasItem) -> void:
	on = item
	_slab.anti_aliasing = true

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

## A filled box, from its upper left corner. `lean` is how far it leans to the right for each step of height.
func slab(x: float, y: float, w: float, h: float, c: Color, a: float = 1.0, lean: float = 0.0) -> void:
	if w <= 0.0 or a * fade < 0.004:
		return
	if lean == 0.0:
		on.draw_rect(Rect2(x - from.x, y - from.y, w, h), tint(c, a))
		return
	_slab.bg_color = tint(c, a)
	_slab.skew = Vector2(lean, 0.0)
	_slab.anti_aliasing_size = real
	on.draw_style_box(_slab, Rect2(x - from.x, y - from.y, w, h))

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
	var points: PackedVector2Array = []
	var colors: PackedColorArray = []
	var index: PackedInt32Array = []
	for i in n:
		var p := at[i]
		var u := (p - at[(i + n - 1) % n]).normalized()
		var v := (at[(i + 1) % n] - p).normalized()
		var out := Vector2(u.y, -u.x) + Vector2(v.y, -v.x)
		out *= real * 0.5 / maxf(0.25, out.length_squared() * 0.5)
		points.append(p - out - from)
		points.append(p + out - from)
		colors.append(full)
		colors.append(none)
		var j := (i + 1) % n
		index.append_array([2 * i, 2 * i + 1, 2 * j + 1, 2 * i, 2 * j + 1, 2 * j])
		if i > 1:
			index.append_array([0, 2 * i - 2, 2 * i])
	RenderingServer.canvas_item_add_triangle_array(on.get_canvas_item(), index, points, colors)

## A box about its middle, turned clockwise, `hw` and `hd` half as wide and as high as it is. With `thick` it has a line around it, and `fill` says how solid the rest is.
func quad(x: float, y: float, hw: float, hd: float, turn: float, c: Color, a: float = 1.0, fill: float = 1.0, thick: float = 0.0) -> void:
	var t := Transform2D(turn, Vector2(x, y))
	if fill > 0.0:
		shape([t * Vector2(-hw, -hd), t * Vector2(hw, -hd), t * Vector2(hw, hd), t * Vector2(-hw, hd)], c, a * fill)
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
	if half <= 0.0 or a * fade < 0.004:
		return
	var whole := half >= PI
	var h := minf(half, PI)
	var n := clampi(ceili(h * sqrt(r1 / real) * 1.3), 4, 72)
	var full := tint(c, a)
	var none := Color(full, 0.0)
	var q := maxf(real, soft) * 0.5
	var points: PackedVector2Array = []
	var colors: PackedColorArray = []
	var index: PackedInt32Array = []
	var middle := (r0 + r1) * 0.5
	for i in n + 1:
		var k := float(i) / n * 2.0 - 1.0
		var way := Vector2.from_angle(mid + k * h)
		var d := (r1 - r0) * 0.5 * (maxf(0.0, 1.0 - k * k) if slim else 1.0)
		var at := Vector2(x, y) - from
		points.append_array([at + way * maxf(0.0, middle - d - q), at + way * maxf(0.0, middle - d + minf(q, d)), at + way * (middle + d - minf(q, d)), at + way * (middle + d + q)])
		var end := none if slim and absf(k) == 1.0 else full
		colors.append_array([full if r0 <= 0.0 else none, end, end, none])
		if i < n:
			var b := i * 4
			for j in 3:
				index.append_array([b + j, b + j + 1, b + j + 5, b + j, b + j + 5, b + j + 4])
	# The two ends are soft as well.
	if not whole and not slim:
		for i: int in [0, n]:
			var b := i * 4
			var side := Vector2.from_angle(mid + (-h if i == 0 else h) + (-PI / 2.0 if i == 0 else PI / 2.0)) * real
			var o := points.size()
			points.append_array([points[b + 1] + side, points[b + 2] + side])
			colors.append_array([none, none])
			index.append_array([b + 1, b + 2, o + 1, b + 1, o + 1, o])
	RenderingServer.canvas_item_add_triangle_array(on.get_canvas_item(), index, points, colors)

## Light that spreads from a place, strongest there.
func cone(x: float, y: float, r: float, mid: float, half: float, c: Color, a: float = 1.0) -> void:
	var points: PackedVector2Array = [Vector2(x, y) - from]
	var colors: PackedColorArray = [tint(c, a)]
	var index: PackedInt32Array = []
	for i in 7:
		points.append(Vector2(x, y) - from + Vector2.from_angle(mid + (i / 3.0 - 1.0) * half) * r)
		colors.append(Color(c, 0.0))
		if i < 6:
			index.append_array([0, i + 1, i + 2])
	RenderingServer.canvas_item_add_triangle_array(on.get_canvas_item(), index, points, colors)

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

## Forgets the words it has laid out: the screen has another size.
static func forget() -> void:
	_lines.clear()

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
	_slab.skew = Vector2.ZERO
	_slab.anti_aliasing_size = real
	_slab.bg_color = tint(Color("1b222a"), a)
	_slab.border_color = tint(Color("8f9aa5"), a)
	_slab.set_border_width_all(1)
	_slab.set_corner_radius_all(roundi(high * (0.5 if round else 0.18)))
	on.draw_style_box(_slab, Rect2(x - from.x, y - high * 0.5 - from.y, w, high))
	_slab.set_border_width_all(0)
	_slab.set_corner_radius_all(0)
	text(BOLD, name, x + w * 0.5, y, INK, a, 0.5, high * 0.5 / (1.14 * 0.729 * E), 0.0)
	return w

static func cap_wide(name: String, high: float) -> float:
	return maxf(high, wide(BOLD, name, high * 0.5 / (1.14 * 0.729 * E)) + high * 0.6) if name != "" else 0.0

# ---- Small helpers, client/hud/say.ts ----

## Quick at first, then settling.
static func ease_(k: float) -> float:
	return 1.0 - pow(1.0 - clampf(k, 0.0, 1.0), 3.0)

## A step from `a` towards `b`, as fast as `speed` says, whatever the frame rate.
static func part(a: float, b: float, dt: float, speed: float) -> float:
	return b if absf(b - a) < 0.002 else a + (b - a) * (1.0 - exp(-dt * speed))
