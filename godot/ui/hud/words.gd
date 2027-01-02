class_name HudWords
extends HudPart
## What is said while nobody can shoot: three, two, one; who took us down and when we are back; through whose eyes we look. And the numbers in the corner for whoever wants them.
## client/hud.ts `count` and `waiting`, client/hud/killcard.ts without its film.

## For so long it can be read who it was, where nobody comes back before the next round.
const READ := 4.0

## Who took us down.
class Down:
	var name: String
	var ours: bool
	## The gun, or what the rules say it was.
	var how: int
	var head: bool
	var far: float
	## How often we took them down, and they us.
	var duel: Vector2i
	## We did it ourselves, or nobody did.
	var alone: bool

var down: Down
## What stands in the corner at the bottom left: the frame rate, and the line with its colour.
var stats: String = ""
var line: String = ""
var line_colour: Color = HudInk.SOFT
var _down_age: float = 9.0
var _a: float = 0.0
var _counted: int = 0
var _count_age: float = 9.0

func clear() -> void:
	down = null
	stats = ""
	line = ""
	_a = 0.0
	_counted = 0

func fell(by: Down) -> void:
	down = by
	_down_age = 0.0

static func how_name(how: int) -> String:
	return {SlamK.HOW_BLOW: "Melee", SlamK.HOW_FRAG: "Frag", SlamK.HOW_BOMB: "Bomb", SlamK.HOW_FALL: "Fell"}.get(how, HudBody.gun_name(how))

func paint(dt: float) -> void:
	_count(dt)
	_card(dt)
	_waiting()
	var x := HudInk.X
	if stats != "":
		x += d.text(HudInk.TINY, stats, x, HudInk.H - HudInk.Y * 0.5, HudInk.SOFT, 0.75) + HudInk.E
	if line != "":
		d.text(HudInk.TINY, line, x, HudInk.H - HudInk.Y * 0.5, line_colour, 0.75 if line_colour == HudInk.SOFT else 1.0)

func _count(dt: float) -> void:
	var n := ceili(f.m.phase_t) if f.m.phase == 0 else 0
	if n != _counted:
		_counted = n
		_count_age = 0.0
	_count_age += dt
	if n <= 0:
		return
	var k := _count_age
	var a := k / 0.16 if k < 0.16 else 1.0 - (k - 0.8) / 0.2 if k > 0.8 else 1.0
	d.text(HudInk.HUGE, str(n), HudInk.W / 2.0, HudInk.H * 0.365, HudInk.HOT if n <= 3 else HudInk.INK, clampf(a, 0.0, 1.0), 0.5, 1.25 if n <= 3 else 0.88, 0.85, 1.5 - 0.5 * HudInk.ease_(k / 0.16))

## Who it was, with what, from how far, and how it stands between the two of us.
func _card(dt: float) -> void:
	_down_age += dt
	var on := down != null and not f.alive and not f.over and (f.eyes == f.view.me or _down_age < READ)
	_a = HudInk.part(_a, 1.0 if on else 0.0, dt, 13.0 if on else 20.0)
	if down == null or _a < 0.01:
		return
	var E := HudInk.E
	var LEAN := HudInk.LEAN
	var c := HudInk.ours if down.ours else HudInk.theirs
	var gun := HudBody.GUNS.has(down.how) or down.how == SlamK.HOW_BLOW
	var who := "You did this yourself" if down.alone else down.name
	var how := how_name(down.how)
	var more: PackedStringArray = []
	if not down.alone:
		if down.how != SlamK.HOW_BOMB:
			more.append("%d m" % roundi(down.far))
		if not down.ours:
			more.append("You %d : %d" % [down.duel.x, down.duel.y])
	var aw := HudInk.arm_size(down.how, 1.62 * E).x + 0.7 * E if gun else 0.0
	var wide := aw + HudInk.wide(HudInk.BODY, how)
	if down.head:
		wide += HudInk.wide(HudInk.BOLD, "Headshot") + 0.8 * E
	for s in more:
		wide += HudInk.wide(HudInk.BODY, s) + 0.8 * E
	var w := maxf(22.0 * E, maxf(HudInk.wide(HudInk.WORD, who, 0.9), wide) + 3.6 * E)
	var h := 5.4 * E
	var s := HudInk.ease_((_down_age - 0.08) / 0.28) if on else 1.0
	var x := HudInk.W / 2.0 - w / 2.0 - (1.0 - s) * 3.0 * E
	var y := HudInk.H * 0.7
	var a := _a * s
	d.slab(x, y, w, h, HudInk.NIGHT, 0.86 * a, LEAN)
	d.slab(x - LEAN * (h / 2.0 - 0.14 * E), y + h - 0.28 * E, w, 0.28 * E, c, a, LEAN)
	var at := x + 1.8 * E
	d.text(HudInk.WORD, who, at + 0.25 * E, y + 1.65 * E, HudInk.INK, a, 0.0, 0.9)
	at -= 0.25 * E
	var mid := y + 3.85 * E
	if gun:
		d.arm(down.how, at + (aw - 0.7 * E) / 2.0, mid, 1.62 * E, HudInk.WHITE, a)
		at += aw
	at += d.text(HudInk.BODY, how, at, mid, HudInk.INK, a) + 0.8 * E
	if down.head:
		at += d.text(HudInk.BOLD, "Headshot", at, mid, HudInk.FIGHT, a) + 0.8 * E
	for q in more:
		at += d.text(HudInk.BODY, q, at, mid, HudInk.SOFT, a) + 0.8 * E

## Down: how long until we are back, or whom we watch.
func _waiting() -> void:
	if f.over or f.view.me < 0 and f.eyes < 0:
		return
	var E := HudInk.E
	var x := HudInk.W / 2.0
	var me := f.view.mine()
	if me != null and me.alive == 0 and f.m.phase == 1:
		var spent := f.m.mode == SlamK.M_CTRL and f.lives.x == 0
		if f.m.mode != SlamK.M_FUSE and not spent:
			var left := maxf(0.0, me.spawn_t)
			d.text(HudInk.LEAD, "Respawn in %.1f" % left, x - HudInk.wide(HudInk.LEAD, "Respawn in 0.0") / 2.0, HudInk.H * 0.84, HudInk.INK)
		elif spent and f.eyes == f.view.me:
			d.text(HudInk.LEAD, "No lives left", x, HudInk.H * 0.84, HudInk.INK, 1.0, 0.5)
	if f.eyes < 0 or f.eyes == f.view.me or f.p == null or f.p.alive == 0:
		return
	var tag := ("Planting" if f.p.team == f.m.attack else "Defusing") if f.p.work > 0.0 else "Watching"
	var hot := f.p.work > 0.0
	var name := f.name_of(f.eyes)
	var a := HudInk.wide(HudInk.BODY, tag) + 0.6 * E
	var w := a + HudInk.wide(HudInk.WORD, name, 0.7) + 2.8 * E
	var h := 2.9 * E
	var l := x - w / 2.0
	var y := HudInk.H * 0.86
	d.slab(l, y, w, h, HudInk.NIGHT, 0.64, HudInk.LEAN)
	d.slab(l - HudInk.LEAN * (h / 2.0 - 0.14 * E), y + h - 0.28 * E, w * clampf(f.p.hp / 100.0, 0.0, 1.0), 0.28 * E, HudInk.HOT if hot else HudInk.ours, 1.0, HudInk.LEAN)
	d.text(HudInk.BODY, tag, l + 1.3 * E, y + h / 2.0, HudInk.HOT if hot else HudInk.SOFT)
	d.text(HudInk.WORD, name, l + 1.3 * E + a, y + h / 2.0, HudInk.WHITE, 1.0, 0.0, 0.7)
