class_name SoundHands
extends RefCounted
## What hands and guns sound like as they work, each click at the moment one sees it. client/sound/hands.ts.

## How far through a move (0 to 1), or how many seconds after a shot, what is heard, and at which pitch.
## Read off the frames of public/arms/moves.bin: where the magazine leaves and comes back, where the bolt is pulled and let go.
const MOVES: Dictionary = {
	SlamK.RIPSAW: {
		"reload": [[0.21, "magout"], [0.57, "magin"], [0.69, "maghit"]], "empty": [[0.22, "magout"], [0.525, "magin"], [0.7, "boltback"], [0.825, "boltfwd"]],
		"raise": [[0.5, "boltback"], [0.8, "boltfwd"]],
	},
	SlamK.HORNET: {
		"reload": [[0.22, "magout", 1.1], [0.635, "magin", 1.1], [0.77, "maghit", 1.12]], "empty": [[0.16, "magout", 1.1], [0.46, "magin", 1.1], [0.735, "boltback", 1.14], [0.855, "boltfwd", 1.14]],
		"raise": [[0.57, "boltback", 1.14], [0.96, "boltfwd", 1.14]],
	},
	SlamK.VERDICT: {
		"reload": [[0.17, "magout", 0.9], [0.39, "magin", 0.9], [0.7, "boltup"], [0.732, "boltpull"], [0.838, "boltpush"], [0.9, "boltdown"]],
		"empty": [[0.17, "magout", 0.9], [0.39, "magin", 0.9], [0.7, "boltup"], [0.732, "boltpull"], [0.838, "boltpush"], [0.9, "boltdown"]],
		"raise": [[0.5, "boltup"], [0.57, "boltpull"], [0.8, "boltpush"], [0.96, "boltdown"]], "cycle": [[0.35, "boltup"], [0.45, "boltpull"], [0.65, "boltpush"], [0.79, "boltdown"]],
	},
	SlamK.SIDEKICK: {
		"reload": [[0.17, "magout", 1.2], [0.645, "magin", 1.2]], "empty": [[0.1, "magout", 1.2], [0.435, "magin", 1.2], [0.84, "boltfwd", 1.24]],
		"raise": [[0.5, "boltback", 1.24], [0.82, "boltfwd", 1.24]],
	},
}
## What each thing sounds like from the first grip until it has left the hand. A frag that was held has lost its pin already.
const OFF: Array = [[0.02, "spoon"], [0.12, "throw"]]
const FRAG: Array = [[0.0, "pin"], [0.02, "spoon"], [0.12, "throw"]]
const STUN: Array = [[0.0, "pin", 1.25], [0.12, "throw"]]
## A grenade in the hand counts its own time, a little higher each time, so nobody has to look.
const COOK: Array = [[0.07, "pin"], [0.6, "fuse"], [1.2, "fuse", 1.06], [1.7, "fuse", 1.12], [2.05, "fuse", 1.2], [2.3, "fuse", 1.3]]
## How long a blow and a climb take.
const BLOW: float = 0.62
const CLIMB: float = 0.4
## How far through somebody else's reload their spent magazine falls out.
const SHED: float = 0.22

## What the hands did a frame ago, -1 for what they did not do.
class State:
	var gun: int = -1
	var reload: float = -1.0
	var melee: float = -1.0
	var nade: float = -1.0
	var cook: float = -1.0
	var mantle: float = -1.0
	var shot: float = 9.0
	var ads: float = 0.0

## What falls to the floor: "brass" or "mag". Whoever drives this decides where that is.
var drops: Callable = Callable()
var _was: State
var _fresh: float = 9.0
var _held: float = -1.0
## Seconds since the last shot, as the bolt counts them.
var _spent: float = 9.0
var _dry: bool = false

static func pulled(gun: int) -> float:
	for b: Array in MOVES[gun].get("cycle", []):
		if b[1] == "boltpull":
			return b[0]
	return 0.0

static func _when(gun: int, how: String, name: String) -> float:
	for b: Array in MOVES[gun][how]:
		if b[1] == name:
			return b[0]
	return -1.0

## Back in play: the gun is brought up, and at the start of a round loaded.
func begin(flourish: bool) -> void:
	_fresh = 0.0 if flourish else 9.0
	_was = null
	_spent = 9.0
	Sfx.play("raise")

func fired() -> void:
	_spent = 0.0

## A rifle put away before its bolt was worked comes back with the rest of that still to do.
func swapped(p: SlamPlayer) -> void:
	_spent = p.gun().gap - p.fire_cd if p.fire_cd > 0.0 else 9.0
	Sfx.play("swap")

func rest() -> void:
	_was = null

static func _part(left: float, whole: float) -> float:
	return clampf(1.0 - left / whole, 0.0, 1.0) if left > 0.0 else -1.0

func _run(beats: Array, a: float, b: float) -> void:
	if b < 0.0 or b <= a:
		return
	for x: Array in beats:
		if a < x[0] and b >= x[0]:
			Sfx.play(x[1], { "rate": x[2] if x.size() > 2 else 1.0 })

func frame(dt: float, p: SlamPlayer) -> void:
	var s := State.new()
	var g := p.gun()
	s.gun = p.gun_id()
	s.reload = _part(p.reload_t, g.reload)
	s.melee = _part(p.melee_t, BLOW)
	s.nade = _part(p.tac_t, SlamK.THROW) if p.tac_t > 0.0 else _part(p.nade_t, SlamK.THROW)
	_held = maxf(0.0, _held) + dt if p.cook > 0.0 and p.nade_t <= 0.0 else -1.0
	s.cook = _held
	s.mantle = _part(p.mantle_t, CLIMB)
	s.ads = p.ads
	_spent += dt
	s.shot = _spent
	if not MOVES.has(s.gun):
		_was = null
		return
	var m: Dictionary = MOVES[s.gun]
	var w := _was
	# The rounds count before the move is over: it goes on as it began.
	if w == null or w.reload < 0.0 or s.reload < w.reload:
		_dry = p.ammo() == 0
	var still := s.ads < 0.05 and p.sprint < 0.1 and s.melee < 0.0 and s.nade < 0.0 and s.shot > 0.3 and s.reload < 0.0 and p.swap_t <= 0.0
	if _fresh < 9.0:
		var a := _fresh
		_fresh = a + dt if still else 9.0
		if still:
			_run(m.raise, a, _fresh)
	if w != null and w.gun == s.gun:
		var how := "empty" if _dry else "reload"
		var from := -1.0 if s.reload < w.reload - 0.3 else w.reload
		_run(m[how], from, s.reload)
		var gone := _when(s.gun, how, "magout")
		var drop := gone + (_when(s.gun, how, "magin") - gone) * 0.3
		if s.reload >= drop and w.reload < drop and drops.is_valid():
			drops.call("mag")
		if s.reload < 0.0:
			var before := 0.0 if s.shot < w.shot else w.shot
			_run(m.get("cycle", []), before, s.shot)
			var out := pulled(s.gun)
			if s.shot >= out and (before < out or (out == 0.0 and s.shot < w.shot)) and drops.is_valid():
				drops.call("brass")
	if w != null:
		if s.ads > 0.12 and w.ads <= 0.12:
			Sfx.play("aim")
		if s.ads < 0.8 and w.ads >= 0.8:
			Sfx.play("aimoff")
		var held := w.cook >= 0.0
		_run(COOK, w.cook if held else -1.0, s.cook)
		if s.nade >= 0.0:
			_run(STUN if p.tac_t > 0.0 else OFF if held or _let_go else FRAG, w.nade, s.nade)
		_let_go = s.nade >= 0.0 and p.tac_t <= 0.0 and (held or _let_go)
		if s.melee >= 0.0 and w.melee < 0.0:
			Sfx.play("knifeout")
			Sfx.play("knifeswing", { "delay": 0.03 })
		if s.mantle >= 0.0 and w.mantle < 0.0:
			Sfx.play("mantle")
	_was = s

## Whether the throw that goes on began with a grenade that was held.
var _let_go: bool = false

## Somebody else loads: the same clicks, from where they stand, each as its moment comes. `a` and `b` are how far they were and are.
static func others(gun: int, dry: bool, a: float, b: float, side: int, with: Callable) -> void:
	if b < 0.0 or b <= a or not MOVES.has(gun):
		return
	for x: Array in MOVES[gun]["empty" if dry else "reload"]:
		if a < x[0] and b >= x[0]:
			Sfx.play(x[1], { "with": with, "side": side, "rate": x[2] if x.size() > 2 else 1.0 })
