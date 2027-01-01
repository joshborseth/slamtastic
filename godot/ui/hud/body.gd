class_name HudBody
extends HudPart
## What belongs to the player: health below on the left, the gun in hand and what there is to throw below on the right, and what can be done here. client/hud/body.ts.

const GUNS: Dictionary = {SlamK.RIPSAW: "Ripsaw", SlamK.HORNET: "Hornet", SlamK.VERDICT: "Verdict", SlamK.SIDEKICK: "Sidekick"}
## How high the plates beside the rounds are, in steps.
const TALL := 2.9
## How high a key is drawn, before what one can do here and before "Reload".
const CAP := 1.6
const CAP_LOW := 1.45

var _calm: float = 0.0
var _last_hp: int = 100
var _struck: float = 9.0
var _was: float = 1.0
var _gun: int = -1
var _held: float = 9.0
var _ammo: int = 0
var _filled: float = 9.0
var _few: float = 0.0
var _asked: float = 0.0
var _prompt: String = ""
var _hold: float = -1.0
var _for: int = -1

func prepare() -> void:
	for high: float in [CAP, CAP_LOW]:
		HudInk.cap_ready(high * HudInk.E)

func clear() -> void:
	_gun = -1
	_last_hp = 100
	_was = 1.0
	_struck = 9.0
	_few = 0.0

static func gun_name(id: int) -> String:
	return GUNS.get(id, "")

var _drawn: Array = []

## Nothing of it is on its way anywhere, and all of its numbers are those it shows.
func still() -> bool:
	var p := f.p
	if p != null and f.eyes >= 0:
		if p.reload_t > 0.0 or _struck < 0.35 or _filled < 0.35 or _held < 2.95 or (_few > 0.0 and _few < 1.0) or (_asked > 0.0 and _asked < 1.0):
			return false
		if absf(_was - p.hp / 100.0) > 0.002 or (_calm > 2.4 and _calm < 3.0):
			return false
	var now: Array = [f.eyes, p != null, HudInk.W, HudInk.H, HudInk.E, f.prompt, f.hold, f.carrier, f.mine]
	if p != null:
		now.append_array([ceili(p.hp), p.gun_id(), p.ammo(), p.main, p.second, p.nades, p.tacs, p.nades_of, p.tacs_of, p.lethal, p.tac, p.ads if _few > 0.0 else 0.0])
	if now == _drawn:
		return true
	_drawn = now
	# What begins now begins from here and not from when it was drawn last.
	_since = minf(_since, every)
	return false

func paint(dt: float) -> void:
	if f.p == null or f.eyes < 0:
		return
	if _for != f.eyes:
		_for = f.eyes
		clear()
	_struck += dt
	_held += dt
	_filled += dt
	_life(dt)
	_arms(dt)
	if f.mine:
		_reload()
	_ask(dt)

## Health steps back while nothing is wrong.
func _life(dt: float) -> void:
	var E := HudInk.E
	var x := HudInk.X
	var base := HudInk.H - HudInk.Y
	var hp := ceili(f.p.hp)
	var low := f.p.hp < 36.0
	var part_ := f.p.hp / 100.0
	_calm = _calm + dt if f.p.hp > 99.5 else 0.0
	if hp < _last_hp - 1:
		_struck = 0.0
	_last_hp = hp
	var a := maxf(0.75, 1.0 - (_calm - 2.5) * 1.2) if _calm > 2.5 else 1.0
	var c := HudInk.BAD if low else HudInk.INK
	var w := 13.6 * E
	var h := HudInk.snap(0.62 * E)
	var k := _struck / 0.3
	var mid := base - h - 1.75 * E
	d.sign_("cross", x + 0.85 * E, mid, 1.15 * E, c, a)
	d.text(HudInk.COUNT, str(hp), x + 1.9 * E, mid, HudInk.BAD if k < 0.5 else c, a, 0.0, 1.0, 0.85, 1.0 + 0.18 * (1.0 - HudInk.ease_(k)))
	d.slab(x, base - h, w, h, HudInk.NIGHT, 0.66 * a, HudInk.LEAN)
	_was = HudInk.part(maxf(_was, part_), part_, dt, 5.0)
	if _was > part_ + 0.005:
		d.slab(x, base - h, w * _was, h, HudInk.BAD, 0.6 * a, HudInk.LEAN)
	d.slab(x, base - h, w * part_, h, HudInk.ALARM if low else HudInk.HOT, a, HudInk.LEAN)
	for i in range(1, 4):
		d.slab(x + w * i / 4.0 - 0.07 * E, base - h, 0.14 * E, h, HudInk.NIGHT, 0.75 * a, HudInk.LEAN)

## Rounds large, everything else small: from the right the rounds, what is thrown, the other gun. The gun itself shows when it was just taken up, then only its name.
func _arms(dt: float) -> void:
	var E := HudInk.E
	var LEAN := HudInk.LEAN
	var p := f.p
	var r := HudInk.W - HudInk.X
	var base := HudInk.H - HudInk.Y
	var w := 13.6 * E
	var h := HudInk.snap(0.62 * E)
	var gun := p.gun()
	var ammo := p.ammo()
	var busy := p.reload_t > 0.0
	if _gun != p.gun_id():
		_gun = p.gun_id()
		_held = 0.0
		_ammo = ammo
	if ammo != _ammo:
		if ammo > _ammo:
			_filled = 0.0
		_ammo = ammo
	var low := ammo <= maxf(1.0, gun.mag * 0.25)
	_few = HudInk.part(_few, 1.0 if low and not busy else 0.0, dt, 14.0)
	var mid := base - h - 1.95 * E
	var mw := d.text(HudInk.LEAD, str(gun.mag), r, mid + 0.6 * E, HudInk.SOFT, 1.0, 1.0, 0.92)
	d.line(r - mw - 0.52 * E, mid + 1.15 * E, r - mw - 0.24 * E, mid + 0.05 * E, 0.3 * E, HudInk.NIGHT, 0.5)
	d.line(r - mw - 0.52 * E, mid + 1.15 * E, r - mw - 0.24 * E, mid + 0.05 * E, 0.13 * E, HudInk.SOFT, 1.0)
	d.text(HudInk.BIG, str(ammo), r - mw - 0.75 * E, mid, HudInk.BAD if low else HudInk.INK, 0.4 if busy else 1.0, 1.0, 1.0, 0.85, 1.0 + 0.16 * (1.0 - HudInk.ease_(_filled / 0.2)))
	# One stroke for each round.
	if busy:
		d.slab(r - w, base - h, w, h, HudInk.NIGHT, 0.66, LEAN)
		d.slab(r - w, base - h, w * clampf(1.0 - p.reload_t / gun.reload, 0.0, 1.0), h, HudInk.HOT, 1.0, LEAN)
	else:
		var many := mini(40, gun.mag)
		var step := (w + 0.12 * E) / many
		var left := ceili(float(ammo) / gun.mag * many)
		d.slabs(left, step, r - w, base - h, step - 0.12 * E, h, HudInk.ALARM if low else HudInk.INK, 1.0, LEAN)
		d.slabs(many - left, step, r - w + left * step, base - h, step - 0.12 * E, h, HudInk.NIGHT, 0.6, LEAN)
	var l := r - w - 0.9 * E
	# Of somebody else we are told what they have left, and not how many they began with.
	if p.lethal != SlamK.NOTHING and maxi(p.nades, p.nades_of) > 0:
		l = _pouch("frag", p.nades, p.nades_of, l, base, HudInk.LETHAL)
	if p.tac != SlamK.NOTHING and maxi(p.tacs, p.tacs_of) > 0:
		l = _pouch("stun", p.tacs, p.tacs_of, l, base, HudInk.TACTICAL)
	var spare := p.second if p.slot == 0 else p.main
	if spare != SlamK.NO_GUN:
		var ow := maxf(3.2 * E, HudInk.arm_size(spare, 1.5 * E).x + 1.4 * E)
		d.slab(l - ow, base - TALL * E, ow, TALL * E, HudInk.NIGHT, 0.5, LEAN)
		d.arm(spare, l - ow / 2.0, base - TALL / 2.0 * E, 1.5 * E, HudInk.WHITE, 0.8, true)
		l -= ow + 0.22 * E
	if f.carrier == f.eyes:
		var bw := 3.2 * E
		d.slab(l - bw, base - TALL * E, bw, TALL * E, HudInk.FIGHT, 1.0, LEAN)
		d.sign_("bomb", l - bw / 2.0, base - TALL / 2.0 * E, 1.9 * E, Color("1a0f00"), 1.0, 0.0)
	# The name stays, the picture leaves.
	var ny := mid - 2.4 * E
	d.text(HudInk.BODY, gun_name(_gun), r, ny, HudInk.SOFT, 0.9, 1.0, 0.95)
	var a := HudInk.ease_(_held / 0.12) if _held < 2.4 else maxf(0.0, 1.0 - (_held - 2.4) / 0.5)
	if a > 0.0:
		var s := HudInk.arm_size(_gun, 4.2 * E)
		d.arm(_gun, r - s.x / 2.0 + (1.0 - HudInk.ease_(_held / 0.16)) * 2.0 * E, ny - 1.1 * E - s.y / 2.0, 4.2 * E, HudInk.WHITE, a, true)

## Something to throw on a plate of its own, with a mark for each that is left. Returns where the next one ends.
func _pouch(icon: String, n: int, of: int, r: float, base: float, c: Color) -> float:
	var E := HudInk.E
	var w := 3.0 * E
	var h := TALL * E
	var x := r - w / 2.0
	d.slab(r - w, base - h, w, h, HudInk.NIGHT, 0.36 if n == 0 else 0.62, HudInk.LEAN)
	d.sign_(icon, x + 0.05 * E, base - h / 2.0 - 0.22 * E, 1.7 * E, HudInk.INK if n == 0 else c, 0.32 if n == 0 else 1.0)
	var many := maxi(of, n)
	var step := minf(0.95 * E, (w - 0.8 * E) / many)
	for i in many:
		d.slab(x + (i - many / 2.0) * step + 0.02 * E, base - 0.5 * E, step - 0.14 * E, 0.22 * E, c if i < n else Color("59646d"), 1.0 if i < n else 0.7, HudInk.LEAN)
	return r - w - 0.22 * E

## Below the sights: out of rounds comes first, because it kills.
func _reload() -> void:
	if _few <= 0.02:
		return
	var E := HudInk.E
	var x := HudInk.W / 2.0
	var dry := f.p.ammo() == 0
	var scope := f.p.ads > 0.9 and f.p.gun_id() == SlamK.VERDICT
	var y := HudInk.H * 0.8 if scope else HudInk.H / 2.0 + (7.0 + 4.0 * f.p.ads) * E
	var a := _few * (1.0 if dry else 0.92)
	var key := HudKeys.of("reload")
	var kw := HudInk.cap_wide(key, CAP_LOW * E) + 0.45 * E if key != "" else 0.0
	var w := kw + HudInk.wide(HudInk.BOLD, "Reload", 1.08)
	d.slab(x - w / 2.0 - 0.7 * E, y - 1.05 * E, w + 1.4 * E, 2.1 * E, HudInk.NIGHT, (0.7 if dry else 0.5) * a, HudInk.LEAN)
	d.cap(key, x - w / 2.0, y, CAP_LOW * E, a)
	d.text(HudInk.BOLD, "Reload", x - w / 2.0 + kw, y, HudInk.BAD if dry else HudInk.HOT, a, 0.0, 1.08)

## What can be done right here, and how far it is done.
func _ask(dt: float) -> void:
	_asked = HudInk.part(_asked, 1.0 if f.prompt != "" else 0.0, dt, 24.0 if f.prompt != "" else 16.0)
	if f.prompt != "":
		_prompt = f.prompt
		_hold = f.hold
	if _prompt == "" or _asked < 0.02:
		return
	var E := HudInk.E
	var x := HudInk.W / 2.0
	var y := HudInk.H * 0.675 + (1.0 - _asked) * 0.5 * E
	var a := _asked
	var key := HudKeys.of("use") if f.mine else ""
	var kw := HudInk.cap_wide(key, CAP * E) + 0.6 * E if key != "" else 0.0
	var w := kw + HudInk.wide(HudInk.LEAD, _prompt, 0.9)
	var h := 2.5 * E
	d.slab(x - w / 2.0 - 0.9 * E, y - h / 2.0, w + 1.8 * E, h, HudInk.NIGHT, 0.68 * a, HudInk.LEAN)
	d.cap(key, x - w / 2.0, y, CAP * E, a)
	d.text(HudInk.LEAD, _prompt, x - w / 2.0 + kw, y, HudInk.INK, a, 0.0, 0.9)
	if _hold >= 0.0:
		d.slab(x - w / 2.0 - 1.1 * E, y + h / 2.0 + 0.16 * E, w + 1.8 * E, 0.34 * E, HudInk.NIGHT, 0.7 * a, HudInk.LEAN)
		d.slab(x - w / 2.0 - 1.1 * E, y + h / 2.0 + 0.16 * E, (w + 1.8 * E) * minf(1.0, _hold), 0.34 * E, HudInk.HOT, a, HudInk.LEAN)
