class_name HudCross
extends RefCounted
## The crosshair as a player builds it, and the short code to share it with: client/hud/cross.ts. With `moves` its lines begin where the widest shot can land.

const SHAPES: PackedStringArray = ["Cross", "T", "Dot", "Circle", "Chevron", "Corners"]
const COLORS: Array = [["White", 0xffffff], ["Green", 0x4dff6a], ["Cyan", 0x3df0ff], ["Yellow", 0xffee33], ["Pink", 0xff5ec8], ["Red", 0xff3b30], ["Orange", 0xff9a1f], ["Black", 0x101418]]
## Every choice in the order of the code, and from what to what it goes.
const CHOICES: Array = [["shape", 0, 5], ["size", 1, 20], ["thick", 1, 8], ["gap", 0, 20], ["moves", 0, 1], ["dot", 0, 1], ["color", 0, 7], ["edge", 0, 1], ["clear", 2, 10], ["warn", 0, 1]]

var shape: int = 0
var size: int = 8
var thick: int = 2
var gap: int = 4
var moves: int = 1
var dot: int = 1
var color: int = 0
var edge: int = 1
var clear: int = 10
## Kept so the codes of the browser game mean the same. Nothing here looks through smoke for an enemy.
var warn: int = 1

## What a code says. Whatever makes no sense in it is as usual.
static func of(code: String) -> HudCross:
	var c := HudCross.new()
	var s := code.strip_edges().to_upper()
	if s.length() != CHOICES.size() + 1 or s[0] != "X":
		return c
	for i in CHOICES.size():
		var v := "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ".find(s[i + 1])
		if v >= CHOICES[i][1] and v <= CHOICES[i][2]:
			c.set(CHOICES[i][0], v)
	return c

func code() -> String:
	var out := "X"
	for o: Array in CHOICES:
		out += "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"[get(o[0])]
	return out

## How far from the middle a shot can land, in the units `high` is given in: `cone` in radians, `fov` the upright field of view in degrees, `high` the height of the picture.
static func gap_of(cone: float, fov: float, high: float) -> float:
	return tan(cone) / tan(deg_to_rad(fov) * 0.5) * high * 0.5

func draw(d: HudInk, x: float, y: float, spread: float, a: float = 1.0) -> void:
	var E := HudInk.E
	var one := HudInk.real
	var ink := Color.hex((COLORS[color][1] as int) << 8 | 0xFF)
	var k := a * clear / 10.0
	var rim := HudInk.px()
	# In whole pixels: the lines are two or three of them wide.
	var t := maxf(one, HudInk.snap(thick * E / 12.5))
	var l := maxf(one, HudInk.snap(size * 0.105 * E))
	var g := HudInk.snap(spread if moves else gap * 0.1 * E + 0.35 * E)
	var s := HudInk.snap(t * 0.5 - one * 0.25)
	var odd := t - 2.0 * s
	x = HudInk.snap(x)
	y = HudInk.snap(y)
	for layer in (2 if edge else 1):
		var w := rim if edge and layer == 0 else 0.0
		var c := Color.BLACK if w > 0.0 else ink
		var o := 0.7 * k if w > 0.0 else k
		match shape:
			0, 1:
				d.slab(x + g - w, y - s - w, l + 2.0 * w, t + 2.0 * w, c, o)
				d.slab(x - g - l - w + odd, y - s - w, l + 2.0 * w, t + 2.0 * w, c, o)
				d.slab(x - s - w, y + g - w, t + 2.0 * w, l + 2.0 * w, c, o)
				if shape == 0:
					d.slab(x - s - w, y - g - l - w + odd, t + 2.0 * w, l + 2.0 * w, c, o)
			2:
				d.arc(x, y, 0.0, maxf(one, size * 0.105 * E / 2.6) + w, 0.0, 4.0, c, o)
			3:
				d.arc(x, y, g + l - t * 0.5 - w, g + l + t * 0.5 + w, 0.0, 4.0, c, o)
			4:
				var q := l + g * 0.6
				for i: int in [-1, 1]:
					d.line(x - i * t * 0.3, y, x + i * q, y + q, t + 2.0 * w, c, o)
			5:
				for i: int in [-1, 1]:
					for j: int in [-1, 1]:
						var p := g * 0.75 - w * 0.5
						var q := g * 0.75 + l * 0.75 + w * 0.5
						d.line(x + i * p, y + j * p, x + i * q, y + j * q, t + 2.0 * w, c, o)
		if dot and shape != 2 and shape != 4:
			d.slab(x - s - w, y - s - w, t + 2.0 * w, t + 2.0 * w, c, o)

const COOK := 3.9
const THICK := 0.13

static func prepare() -> void:
	var E := HudInk.E
	HudInk.ring((COOK - 1.7 * THICK) * E, (COOK + 1.7 * THICK) * E, 4.0)
	for i in 900:
		HudInk.ring((COOK - THICK) * E, (COOK + THICK) * E, PI * i / 899.0)

## The frag burns in our own hand: what is left of the fuse goes round the sights, with a dot in the middle, and warns when it is time.
static func cook(d: HudInk, x: float, y: float, left: float) -> void:
	var E := HudInk.E
	var half := PI * left
	var late := left < 0.3
	var c := HudInk.ALARM if late else HudInk.FIGHT
	var r := COOK * E
	var t := THICK * E
	d.arc(x, y, r - 1.7 * t, r + 1.7 * t, 0.0, 4.0, Color.BLACK, 0.42)
	d.arc(x, y, r - t, r + t, half - PI / 2.0, half, c)
	d.arc(x, y, 0.0, 0.24 * E, 0.0, 4.0, Color.BLACK, 0.6)
	d.arc(x, y, 0.0, 0.15 * E, 0.0, 4.0, c)
