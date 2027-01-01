class_name HudMarks
extends HudPart
## Signs that stand over places in the world: client/hud/marks.ts. The names over friends are not ours to draw (actors/soldiers).

const RING := 0.1
## How large a sign is, and how much smaller where its place is far off.
const SIZE := 2.6
const FAR := 0.86
var _seen: Dictionary = {}
var _taken: PackedVector2Array = []

func clear() -> void:
	_seen.clear()

func prepare() -> void:
	var E := HudInk.E
	for size: float in [SIZE * E, SIZE * E * FAR]:
		var r := size * 0.63
		for pieces: int in [1, int(SlamK.PARTS)]:
			var whole := PI / pieces
			for i in 500:
				HudInk.ring(r - RING * E, r + RING * E, whole * i / 499.0)
		HudInk.ring(r - RING * E, r + RING * E, 4.0)
		HudInk.ring(size * 0.44, size * 0.47, 4.0)

static func tone_color(t: int) -> Color:
	return HudInk.ours if t == HudFrame.OURS else HudInk.theirs if t == HudFrame.THEIRS else HudInk.FIGHT if t == HudFrame.FIGHT else HudInk.INK

## Where a sign stands on the screen, as Vector3(x, y, edge): from -1 to 1 with y up, and 1 when the place is out of the picture and the sign sticks to its edge.
## `at` is what HudFrame.project says, `lift` how much higher than the place the sign stands so its words do not cover who is there.
static func stick(at: Vector3, lift: float) -> Vector3:
	var x := at.x
	var y := at.y + lift
	var behind := at.z <= 0.0
	if not behind and absf(x) <= 0.93 and absf(y) <= 0.8:
		return Vector3(x, y, 0.0)
	if behind:
		y = -absf(y) - 0.4
	var k := maxf(maxf(absf(x) / 0.93, absf(y) / (0.62 if y > 0.0 else 0.6)), 0.001)
	if behind or k > 1.0:
		return Vector3(x / k, y / k, 1.0)
	return Vector3(x, y, 0.0)

func paint(dt: float) -> void:
	_taken.clear()
	for q in f.marks:
		_mark(q, dt)

## Which sign already stands there, or -1.
func _on(x: float, y: float) -> int:
	for i in _taken.size():
		if absf(_taken[i].x - x) < HudInk.H * 0.06 and absf(_taken[i].y - y) < HudInk.H * 0.075:
			return i
	return -1

func _mark(q: HudFrame.Mark, dt: float) -> void:
	var E := HudInk.E
	var W := HudInk.W
	var H := HudInk.H
	var scope := f.p != null and f.p.ads > 0.9 and f.p.gun_id() == SlamK.VERDICT
	var ads := f.p.ads if f.p != null else 0.0
	# It stands on its place with all that is written under it, so it covers nobody there.
	var size := SIZE * E * (FAR if q.far > 45.0 else 1.0)
	var ring := q.part >= 0.0
	var words := size * 0.5 + (0.98 if ring else 0.78) * E
	var foot := 0.0 if q.borne else (words + 1.66 * E) * 2.0 / H
	var at := stick(f.seen(q.at), foot)
	var edge := at.z > 0.0
	var px := (at.x * 0.5 + 0.5) * W
	var py := (-at.y * 0.5 + 0.5) * H
	if q.borne and not edge:
		d.sign_(q.icon, px, py - 2.9 * E, 1.7 * E, HudInk.FIGHT, 0.3 if scope else 1.0, 1.0)
		return
	# At the edge signs stand over one another, and one that makes way for a second may not land on a third.
	var crowded := false
	var way := 0.0
	for n in 5:
		var i := _on(px, py)
		if i < 0:
			break
		if not edge:
			crowded = true
			break
		if way == 0.0:
			way = -1.0 if _taken[i].y > H * 0.6 else 1.0
		py = _taken[i].y + way * H * 0.08
	if not q.here:
		_taken.append(Vector2(px, py))
	# Under the sights a sign must never hide who stands there, and whoever stands in the place needs no sign to it.
	var mid := Vector2(at.x * W / H, maxf(at.y - foot, minf(0.0, at.y))).length()
	var wish := 1.0
	if q.here or (q.far < 3.0 and not edge):
		wish = 0.0
	elif scope:
		wish = 0.25
	elif mid < 0.16:
		wish = 0.1 if ads > 0.6 else 0.26
	elif ads > 0.6:
		wish = 0.5
	var a := HudInk.part(_seen.get(q.id, 0.0), wish, dt, 14.0)
	_seen[q.id] = a
	if a < 0.02:
		return
	var c := tone_color(q.tone)
	if ring:
		var r := size * 0.63
		d.arc(px, py, r - RING * E, r + RING * E, 0.0, 4.0, HudInk.NIGHT, 0.5 * a)
		var hole := 0.09 if q.pieces > 1 else 0.0
		var whole := PI / q.pieces
		for i in q.pieces:
			var half := (whole - hole) * clampf(q.part * q.pieces - i, 0.0, 1.0)
			if half > 0.01:
				d.arc(px, py, r - RING * E, r + RING * E, half + hole + 2.0 * whole * i - PI / 2.0, half, c, a)
	var s := size * (0.88 if ring else 1.0)
	var open := q.tone == HudFrame.OPEN
	var theirs := q.tone == HudFrame.THEIRS
	# Shapes say whose a place is without the colour: a shield for ours, a diamond for theirs, round for anyone's.
	if open:
		d.sign_("disc", px, py, s, HudInk.NIGHT, 0.75 * a, 0.0)
		if not ring:
			d.arc(px, py, s * 0.44, s * 0.47, 0.0, 4.0, HudInk.INK, a)
	else:
		d.sign_("shield" if q.tone == HudFrame.OURS else "diamond" if theirs else "disc", px, py, s * (1.16 if theirs else 1.0), c, a, 0.7)
	var ink := HudInk.INK if open else HudInk.DARK
	var up := -0.03 * s if q.tone == HudFrame.OURS else 0.0
	if q.letter != "":
		d.text(HudInk.LEAD, q.letter, px, py + up, ink, a, 0.5, 1.02, 0.85 if open else 0.0)
	else:
		d.sign_(q.icon, px, py + up, s * (0.52 if theirs else 0.6), ink, a, 0.85 if open else 0.0)
	if crowded:
		return
	var ty := py + words
	if not edge:
		d.text(HudInk.BOLD, q.label, px, ty, HudInk.WHITE, a, 0.5, 0.94)
		ty += 1.16 * E
	d.text(HudInk.TINY, "%d m" % roundi(q.far), px, ty, HudInk.SOFT, a, 0.5)
