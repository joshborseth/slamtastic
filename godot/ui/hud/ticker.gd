class_name HudTicker
extends HudPart
## Words that come and go: who took down whom, points, the few medals worth a look, and the big calls. client/hud/ticker.ts.
## All of it keeps clear of where enemies stand: the feed in its corner, calls high up, points low beside the gun.

class Line:
	var by: String
	var by_ours: bool
	var who: String
	var who_ours: bool
	## The gun, or what the rules say it was, or -1 for something that was no kill.
	var how: int
	var mine: bool
	var alone: bool
	var head: bool
	## No kill but something else worth knowing, with this sign, and `who` says what.
	var note: String = ""
	var age: float = 0.0
	var y: float = -1.0

class Said:
	var what: String
	var age: float = 0.0

const SIGN: Dictionary = {SlamK.HOW_FRAG: "frag", SlamK.HOW_BOMB: "bomb"}
## For so long points can be read, in seconds.
const SHOWN := 1.35
const FEED := 5
## Medals: only those that say how a fight went. What they are called, their sign, and whether they are rare.
const MEDALS: Dictionary = {"double": ["Double kill", "two", false], "triple": ["Triple kill", "three", false], "quad": ["Quad kill", "four", true], "ace": ["Ace", "ace", true], "clutch": ["Clutch", "clutch", true]}

var lines: Array[Line] = []
var _said: Array[Said] = []
var _total: int = 0
var _point_age: float = 9.0
var _medal: String = ""
var _medal_age: float = 9.0
var _queue: PackedStringArray = []
var title: String = ""
var under: String = ""
## Whose news it is: HudFrame.OPEN, OURS or THEIRS.
var _tone: int = 0
var _large: bool = false
var _left: float = 0.0
var _age: float = 9.0
var _low: float = 0.0

func clear() -> void:
	lines.clear()
	_said.clear()
	_queue.clear()
	_medal = ""
	_total = 0
	_point_age = 9.0
	_left = 0.0
	_age = 9.0

## Nothing comes, goes or moves up. What is new gets the time that has passed since the last picture as a debt, or it would be older than it is when it is first seen.
func still() -> bool:
	if not _queue.is_empty() or _point_age < SHOWN + 0.05 or _medal_age < 2.3 or (_low > 0.0 and _low < 1.0):
		return false
	if _left > 0.0 and (_age + _since < 0.35 or _left - _since < 0.3 or _large):
		return false
	for i in lines.size():
		var l := lines[i]
		var age := l.age + _since
		if age < 0.3 or age > (7.0 if l.mine else 5.2) or absf(l.y - i * 2.02 * HudInk.E) > 0.5:
			return false
	# Big words step back while somebody aims.
	if _left > 0.0 and f.p != null and f.p.ads > 0.0 and f.p.ads < 1.0:
		return false
	return _low == (1.0 if _left > 0.0 else 0.0)

func _debt() -> float:
	return -minf(_since, 0.25)

func fell(l: Line) -> void:
	l.age = _debt()
	lines.push_front(l)
	if lines.size() > FEED:
		lines.resize(FEED)

## Points add up while they keep coming.
func points(n: int, what: String) -> void:
	if _point_age > SHOWN:
		_total = 0
		_said.clear()
	_total += n
	_point_age = _debt()
	var s := Said.new()
	s.age = _debt()
	s.what = what
	_said.push_front(s)
	if _said.size() > 3:
		_said.resize(3)

func medal(m: String) -> void:
	if _queue.size() < 3:
		_queue.append(m)

func banner(a: String, b: String, seconds: float, tone: int = HudFrame.OPEN, large: bool = false) -> void:
	title = a
	under = b
	_left = seconds - _debt()
	_age = _debt()
	_tone = tone
	_large = large

## We are down: what the big words say about us is over.
func hush() -> void:
	if not _large:
		_left = minf(_left, 0.25)

## Whether a banner can be read right now.
func says() -> bool:
	return _left > 0.0

func paint(dt: float) -> void:
	var aim := f.p.ads if f.p != null and f.eyes >= 0 else 0.0
	_feed(dt)
	_call(dt, aim)
	_medals(dt, aim)
	_points(dt, aim)

func _feed(dt: float) -> void:
	var E := HudInk.E
	var LEAN := HudInk.LEAN
	var r := HudInk.W - HudInk.X
	var h := 1.8 * E
	var top := HudInk.Y
	for l in lines:
		l.age += dt
	lines = lines.filter(func(l: Line) -> bool: return l.age <= (7.4 if l.mine else 5.6))
	for i in lines.size():
		var l := lines[i]
		var y := i * (h + 0.22 * E)
		l.y = y if l.y < 0.0 else HudInk.part(l.y, y, dt, 18.0)
		var out := l.age - (7.0 if l.mine else 5.2)
		var a := minf(HudInk.ease_(l.age / 0.1), 1.0 - out / 0.4 if out > 0.0 else 1.0)
		var slide := (1.0 - HudInk.ease_(l.age / 0.16)) * 1.6 * E
		var gun := l.note == "" and (HudBody.GUNS.has(l.how) or l.how == SlamK.HOW_BLOW)
		var sign_name: String = l.note if l.note != "" else SIGN.get(l.how, "skull")
		var aw := HudInk.arm_size(l.how, 1.7 * E).x if gun else 1.3 * E
		var gap := 0.6 * E
		var mate := l.note == "" and not l.alone and l.by_ours == l.who_ours
		var back := HudInk.wide(HudInk.TINY, "Friendly fire") + 1.2 * E if mate else 0.0
		var who := HudInk.wide(HudInk.BOLD, l.who)
		var by := 0.0 if l.alone else HudInk.wide(HudInk.BOLD, l.by)
		var w := 1.5 * E + who + (by + gap if by > 0.0 else 0.0) + aw + gap + (1.45 * E if l.head else 0.0) + back
		var mid := top + l.y + h / 2.0
		var x := r - w + slide
		d.slab(x, top + l.y, w, h, HudInk.NIGHT, (0.88 if l.mine else 0.6) * a, LEAN)
		if l.mine:
			d.slab(x + w - 0.24 * E, top + l.y, 0.24 * E, h, HudInk.HOT if l.by_ours else HudInk.theirs, a, LEAN)
		if back > 0.0:
			d.slab(x + w - back - (0.24 * E if l.mine else 0.0), top + l.y, back, h, HudInk.FIGHT, 0.8 * a, LEAN)
		x += 0.75 * E
		if by > 0.0:
			x += d.text(HudInk.BOLD, l.by, x, mid, HudInk.ours if l.by_ours else HudInk.theirs, a) + gap
		if gun:
			d.arm(l.how, x + aw / 2.0, mid, 1.7 * E, HudInk.WHITE, a)
		else:
			d.sign_(sign_name, x + aw / 2.0, mid, 1.3 * E, HudInk.HOT if l.note != "" else HudInk.WHITE, a)
		x += aw + gap
		if l.head:
			d.sign_("head", x + 0.5 * E, mid, 1.15 * E, HudInk.HOT, a)
			x += 1.45 * E
		d.text(HudInk.BOLD, l.who, x, mid, HudInk.INK if l.note != "" else HudInk.ours if l.who_ours else HudInk.theirs, a)
		if mate:
			d.text(HudInk.TINY, "Friendly fire", r - (0.24 * E if l.mine else 0.0) - back / 2.0 + slide, mid, HudInk.DARK, a, 0.5, 1.0, 0.0)

## Below and to the right of the sights, over our own gun and lower than the feet of whoever is worth a shot, and soon gone.
func _points(dt: float, aim: float) -> void:
	_point_age += dt
	var out := (_point_age - SHOWN + 0.2) / 0.2
	if out > 1.0 or _said.is_empty():
		return
	var E := HudInk.E
	var a := (1.0 - out if out > 0.0 else 1.0) * (1.0 - 0.15 * aim)
	var x := HudInk.W / 2.0 + (7.5 + 1.5 * aim) * E
	var y := HudInk.H / 2.0 + (7.8 + 0.8 * aim) * E
	d.text(HudInk.COUNT, "%+d" % _total, x, y, HudInk.theirs if _total < 0 else HudInk.HOT, a, 0.0, 1.0, 0.85, 1.0 + 0.34 * (1.0 - HudInk.ease_(_point_age / 0.2)))
	for i in _said.size():
		var s := _said[i]
		s.age += dt
		var k := HudInk.ease_(s.age / 0.14)
		d.text(HudInk.BODY, s.what, x, y + (1.95 + i * 1.32 - (1.0 - k) * 0.5) * E, HudInk.SOFT if i > 0 else HudInk.INK, a * k * (0.75 if i > 0 else 1.0))

## One flat plate below what the match is about: a sign and a name. The rarest are mint all over.
func _medals(dt: float, aim: float) -> void:
	var E := HudInk.E
	_low = HudInk.part(_low, 1.0 if _left > 0.0 and not _large else 0.0, dt, 12.0)
	_medal_age += dt
	if (_medal == "" or _medal_age > 2.0) and not _queue.is_empty():
		_medal = _queue[0]
		_queue.remove_at(0)
		_medal_age = 0.0
	if _medal == "" or _medal_age > 2.2 or _large:
		return
	var of: Array = MEDALS[_medal]
	var rare: bool = of[2]
	var big := 1.2 if rare else 1.0
	var out := (_medal_age - 2.0) / 0.2
	var a := (1.0 - out if out > 0.0 else 1.0) * (1.0 - 0.45 * aim)
	var h := 2.1 * E * big
	var sq := 2.2 * E * big
	var w := (HudInk.wide(HudInk.BOLD, of[0]) + 3.5 * E) * big
	var open := HudInk.ease_(_medal_age / 0.16)
	var x := HudInk.W / 2.0 - w / 2.0
	var mid := maxf(HudInk.H * 0.15, HudInk.Y + 7.1 * E) + _low * 4.4 * E
	d.slab(x, mid - h / 2.0, w * open, h, HudInk.HOT if rare else HudInk.NIGHT, (1.0 if rare else 0.76) * a, HudInk.LEAN)
	d.slab(x, mid - h / 2.0, minf(sq, w * open), h, HudInk.DARK if rare else HudInk.INK, a, HudInk.LEAN)
	d.sign_(of[1], x + sq / 2.0, mid, 1.5 * E * big, HudInk.HOT if rare else HudInk.DARK, a, 0.0)
	d.text(HudInk.BOLD, of[0], x + sq + 0.6 * E * big, mid, HudInk.DARK if rare else HudInk.INK, a * open, 0.0, big, 0.0 if rare else 0.85)

## The big words: high up in a fight, large in the middle only when all is over.
func _call(dt: float, aim: float) -> void:
	_age += dt
	if _left <= 0.0:
		return
	_left -= dt
	var E := HudInk.E
	var k := HudInk.ease_(_age / 0.2)
	var a := clampf(minf(k, _left / 0.25), 0.0, 1.0) * (1.0 if _large else 1.0 - 0.35 * aim)
	var c := HudMarks.tone_color(_tone)
	var x := HudInk.W / 2.0
	if _large:
		var top := HudInk.H * 0.385
		d.slab(0.0, top - 5.4 * E, HudInk.W, 11.8 * E, HudInk.NIGHT, 0.72 * a)
		d.slab(0.0, top - 5.4 * E, HudInk.W, 0.24 * E, c, a)
		d.text(HudInk.HUGE, title.to_upper(), x, top - 0.6 * E, c, a, 0.5, 1.0, 0.85, 1.6 - 0.6 * k)
		d.text(HudInk.WORD, under, x, top + 4.4 * E, HudInk.INK, a, 0.5, 0.95)
		return
	# In a low window the line about the match reaches further down than its share.
	var y := maxf(HudInk.H * 0.148 - 1.4 * E, HudInk.Y + 5.6 * E)
	var w := maxf(14.0 * E, maxf(HudInk.wide(HudInk.WORD, title.to_upper(), 0.9), HudInk.wide(HudInk.BODY, under))) + 4.0 * E
	var open := w * k
	var dark := _tone == HudFrame.OPEN
	d.slab(x - open / 2.0, y, open, 2.9 * E, HudInk.NIGHT if dark else c, (0.86 if dark else 0.94) * a, HudInk.LEAN)
	if under != "":
		d.slab(x - open / 2.0 - HudInk.LEAN * 2.2 * E, y + 2.9 * E, open, 1.6 * E, HudInk.NIGHT, 0.8 * a, HudInk.LEAN)
	var t := clampf((_age - 0.06) / 0.1, 0.0, 1.0) * a
	d.text(HudInk.WORD, title.to_upper(), x, y + 1.45 * E, HudInk.WHITE, t, 0.5, 0.9)
	d.text(HudInk.BODY, under, x - HudInk.LEAN * 2.2 * E, y + 3.7 * E, HudInk.INK, t, 0.5, 0.98)
